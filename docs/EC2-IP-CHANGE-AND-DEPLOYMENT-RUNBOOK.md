# EC2 IP Change & Deployment Runbook

**Project:** Campus Lost and Found Portal (`campus.lost.and.found.portal`)  
**Architecture:** GitHub Actions → GHCR → MacBook Air M2 Self-Hosted Runner (SSH) → Puppet Master (`10.30.1.10`) → Puppet Agent (`10.30.2.10`) → Docker Container (`:5001`)  
**AWS Region:** `ap-south-1` | **Terraform Source of Truth:** `terraform-puppet-nagios-tf/` (Local State)

> [!CAUTION]
> **Never store private keys (`devpupAsia.pem`), tokens, or GitHub Secret values in this repository.**  
> **Never disable `StrictHostKeyChecking` or use `/dev/null` as `UserKnownHostsFile`.**

---

## A. Why IP Addresses Change (and What Stays the Same)

When you **stop** and **start** the EC2 instances (`campus-lost-and-found-master` and `campus-lost-and-found-agent`) in AWS to save compute cost:

| Identity / Address Type | Changes on EC2 Stop/Start? | Why / Details |
|---|---|---|
| **EC2 Public IPv4** | **Yes** | AWS releases the auto-assigned ephemeral public IPv4 when an instance stops and assigns a new public IPv4 on start (we intentionally avoid Elastic IPs / NAT Gateways to keep idle costs minimal). |
| **Mac Workstation / Runner Public IPv4** | **Periodic** | Home/mobile ISPs assign dynamic IPv4 addresses; switching Wi-Fi networks, rebooting a router, or ISP DHCP renewal changes your Mac's outbound IP. |
| **EC2 Private IPv4** | **No** | Statically assigned in Terraform (`10.30.1.10` for Puppet Master, `10.30.2.10` for Puppet Agent). Puppet Master–Agent (`8140`) and Nagios/NRPE (`5666`, `80`, `ICMP`) communicate internally using these static IPs and `/etc/hosts` — they never change on stop/start. |
| **Elastic IPs (EIPs)** | *N/A* | An EIP is a static public IPv4 allocated to your AWS account that survives instance stops. **This project does not use EIPs.** |
| **EC2 SSH Host Key Pair** (`/etc/ssh/ssh_host_*_key`) | **No** | Stored on each instance's encrypted 16 GiB EBS root volume. The server keeps the exact same cryptographic identity across stop/start. Only the `IP -> host key` mapping in `known_hosts` breaks because `ssh` and `ssh-keygen -F` look up entries by IP address. |

### How SSH Verification Works in Our Project
- **Manual terminal SSH** on your Mac uses `~/.ssh/known_hosts` (and `puppet/scripts/orchestrate-phase4.sh` defaults to `~/.ssh/known_hosts` only when invoked locally without a 5th/6th argument).
- **GitHub Actions CI/CD** (`.github/workflows/ci-cd.yml` and `.github/workflows/puppet-configuration.yml`) **never reads `~/.ssh/known_hosts`**. Instead, each job creates an isolated temporary directory under `$RUNNER_TEMP`, writes `secrets.KNOWN_HOSTS` to a temporary `known_hosts` file, passes it explicitly to `puppet/scripts/orchestrate-phase4.sh`, and deletes it in the `Cleanup Ephemeral SSH Credentials` step.
- `orchestrate-phase4.sh` connects directly by IP (`ubuntu@$MASTER_IP`, `ubuntu@$AGENT_IP`) with `StrictHostKeyChecking=yes` and verifies both IPs exist in that file via `ssh-keygen -F "$target_ip" -f "$hosts_path"`. Therefore, whenever an EC2 public IP changes, `secrets.KNOWN_HOSTS` must contain an entry for the new IP.

---

## B. What Needs Updating After an IP Change

| Component | Needs updating? | Reason & Condition |
|---|---|---|
| `MASTER_PUBLIC_IP` (GitHub `production` secret) | **Yes — whenever Master stops/starts** | `ci-cd.yml` connects to Puppet Master via `secrets.MASTER_PUBLIC_IP`. |
| `AGENT_PUBLIC_IP` (GitHub `production` secret) | **Yes — whenever Agent stops/starts** | `ci-cd.yml` connects to Puppet Agent via `secrets.AGENT_PUBLIC_IP` to trigger `puppet agent -t` and health checks. |
| AWS Security Group SSH rules (Port `22`) | **Only if Mac IP changed** | Both `campus-lost-and-found-master-sg` (`sg-0f64bc68df98e4598`) and `campus-lost-and-found-agent-sg` (`sg-07b6f07b2e42ca6e6`) restrict port `22` to your Mac's `/32` CIDR. |
| AWS Security Group HTTP rule (Port `80`) | **Only if Mac IP changed & using Nagios UI** | `campus-lost-and-found-master-sg` restricts Nagios Core (`/nagios4/`) on port `80` to your `/32` CIDR. Does **not** affect CI/CD deployment, nor Agent port `5001` (`0.0.0.0/0`). |
| Mac local `~/.ssh/known_hosts` | **Recommended (required for manual SSH)** | Needed if you SSH manually from Terminal or run `orchestrate-phase4.sh` locally without a custom `known_hosts` path. Not used by GitHub Actions. |
| GitHub `KNOWN_HOSTS` (`production` secret) | **Yes — whenever Master or Agent IP changes** | `ci-cd.yml` validates `${{ secrets.KNOWN_HOSTS }}` with `ssh-keygen -F <NEW_IP>`. Even though the EC2 host key did not change, the entry must be indexed under the new IP. |
| SSH private key (`devpupAsia.pem` / `SSH_PRIVATE_KEY`) | **No** | Both instances remain tied to key pair `devpupAsia`. |
| Terraform configuration / `terraform.tfstate` | **No — DO NOT run `terraform apply`** | Terraform config and local state are bypassed when managing start/stop IPs and manual SG rules. Running `apply` can propose replacing instances (see Section G). |
| Self-hosted runner (`ragnar-macbook-m2`) | **No config change (must be running)** | Ensure `./run.sh` in `~/actions-runner` is active in a terminal when triggering deployments; registration does not depend on EC2 IPs or your dynamic Mac IP. |

---

## C. Exact Recurring Procedure (After Stop & Restart)

> Set shell variables carefully in the **same terminal session** and check that they are non-empty before using them.

### 1. Check Your Current Mac Public IPv4
```bash
MY_IP="$(curl -4 -s --max-time 5 https://checkip.amazonaws.com)"
echo "Current Mac Public IP: ${MY_IP}/32"
```

### 2. Check Current EC2 Public IPs
Static instance IDs for this project:
- Puppet Master: `i-036ece70d76db56dd`
- Puppet Agent: `i-01d7bc4b4817c7b5b`

```bash
aws ec2 describe-instances \
  --region ap-south-1 \
  --instance-ids i-036ece70d76db56dd i-01d7bc4b4817c7b5b \
  --query 'Reservations[].Instances[].[Tags[?Key==`Name`].Value|[0],InstanceId,State.Name,PublicIpAddress,PrivateIpAddress]' \
  --output table
```

Assign the new IPs explicitly in your shell and verify they are populated:
```bash
MASTER_IP="<MASTER_PUBLIC_IP>"
AGENT_IP="<AGENT_PUBLIC_IP>"
echo "MASTER_IP=${MASTER_IP:?missing}  AGENT_IP=${AGENT_IP:?missing}"
```

### 3. Update AWS Security Group Inbound Rules (If Mac IP Changed)
Check existing rules on Master SG (`sg-0f64bc68df98e4598`) and Agent SG (`sg-07b6f07b2e42ca6e6`):
```bash
aws ec2 describe-security-group-rules \
  --region ap-south-1 \
  --filters Name=group-id,Values=sg-0f64bc68df98e4598,sg-07b6f07b2e42ca6e6 \
  --query 'SecurityGroupRules[?!IsEgress && (FromPort==`22` || FromPort==`80`)].[GroupId,SecurityGroupRuleId,FromPort,CidrIpv4,Description]' \
  --output table
```

If `CidrIpv4` does not match `${MY_IP}/32`:
- **AWS Console:** EC2 → Security Groups → edit the Port `22` (SSH) rule in **both** `campus-lost-and-found-master-sg` and `campus-lost-and-found-agent-sg` to `${MY_IP}/32` (and Port `80` in `campus-lost-and-found-master-sg` for Nagios UI access).
- **Or AWS CLI** (using the rule IDs returned above):
```bash
# Replace <RULE_ID> values from describe-security-group-rules output if needed
aws ec2 modify-security-group-rules --region ap-south-1 --group-id sg-0f64bc68df98e4598 \
  --security-group-rules SecurityGroupRuleId=sgr-00174ecd69f255c13,SecurityGroupRule="{IpProtocol=tcp,FromPort=22,ToPort=22,CidrIpv4=${MY_IP}/32,Description='SSH administrative access from trusted admin CIDR'}"

aws ec2 modify-security-group-rules --region ap-south-1 --group-id sg-0f64bc68df98e4598 \
  --security-group-rules SecurityGroupRuleId=sgr-0ffb23152a6c05536,SecurityGroupRule="{IpProtocol=tcp,FromPort=80,ToPort=80,CidrIpv4=${MY_IP}/32,Description='Nagios Core web dashboard access from trusted admin CIDR'}"

aws ec2 modify-security-group-rules --region ap-south-1 --group-id sg-07b6f07b2e42ca6e6 \
  --security-group-rules SecurityGroupRuleId=sgr-016a87a57909a20c5,SecurityGroupRule="{IpProtocol=tcp,FromPort=22,ToPort=22,CidrIpv4=${MY_IP}/32,Description='SSH administrative access from trusted admin CIDR'}"
```

Verify port `22` reachability before scanning host keys:
```bash
nc -zv -w 5 "$MASTER_IP" 22 && nc -zv -w 5 "$AGENT_IP" 22
```

### 4. Verify SSH Host Keys Safely (Never Blind-Trust `ssh-keyscan`)
Scan keys into a temporary file, then **verify SHA256 fingerprints** before accepting them:
```bash
ssh-keyscan -H -T 10 "$MASTER_IP" "$AGENT_IP" > /tmp/github_known_hosts
ls -lh /tmp/github_known_hosts   # Must be non-zero (> 0 bytes)
ssh-keygen -lf /tmp/github_known_hosts
```

**Verify the fingerprints** against either:
1. **Your already-trusted fingerprints in `~/.ssh/known_hosts`** (most reliable after EC2 stop/start, because EC2 console output buffers often clear/rotate after restarts):
   - Master (`campus-lost-and-found-master`, `i-036ece70d76db56dd`) trusted ED25519 fingerprint:
     `256 SHA256:eRNvGaOcwCki1Mr80/UX3eNCzUa7DQEG6V8plxbn3lQ`
   - Agent (`campus-lost-and-found-agent`, `i-01d7bc4b4817c7b5b`) trusted ED25519 fingerprint:
     `256 SHA256:05AzovHM2LgeuCBLFuIMVMqCCZwxAl63WNb4WeTLS7A`
   *(You can confirm the previously saved fingerprints in your local `~/.ssh/known_hosts` with `ssh-keygen -lf ~/.ssh/known_hosts`.)*
2. **Or EC2 Console Output** (when instances were freshly launched):
```bash
aws ec2 get-console-output --region ap-south-1 --instance-id i-036ece70d76db56dd --output text | grep -A 12 "SSH HOST KEY FINGERPRINTS"
aws ec2 get-console-output --region ap-south-1 --instance-id i-01d7bc4b4817c7b5b --output text | grep -A 12 "SSH HOST KEY FINGERPRINTS"
```

> [!WARNING]
> Only proceed once the `ED25519` / `ECDSA` / `RSA` SHA256 fingerprints in `/tmp/github_known_hosts` match the trusted Master and Agent host keys.

### 5. Update Mac Local `~/.ssh/known_hosts` (For Terminal / Manual SSH)
```bash
# Append only after verifying fingerprints in Step 4
cat /tmp/github_known_hosts >> ~/.ssh/known_hosts
chmod 600 ~/.ssh/known_hosts

# Confirm both new IPs resolve cleanly
ssh-keygen -F "$MASTER_IP" -f ~/.ssh/known_hosts >/dev/null && echo "Master in local known_hosts: OK"
ssh-keygen -F "$AGENT_IP"  -f ~/.ssh/known_hosts >/dev/null && echo "Agent in local known_hosts: OK"
```

### 6. Update GitHub `production` Environment Secrets
Copy the verified host keys to your clipboard:
```bash
pbcopy < /tmp/github_known_hosts
```
Then remove the temporary file:
```bash
rm -f /tmp/github_known_hosts
```

In GitHub: **Repository → Settings → Environments → `production`**:
1. Update **`MASTER_PUBLIC_IP`** → value of `$MASTER_IP`
2. Update **`AGENT_PUBLIC_IP`** → value of `$AGENT_IP`
3. Update **`KNOWN_HOSTS`** → paste the clipboard contents
4. Leave **`SSH_PRIVATE_KEY`** untouched (unless the `.pem` key itself was rotated).

*(If you also invoke `.github/workflows/puppet-configuration.yml` manually via **workflow_dispatch**, provide the current `MASTER_PUBLIC_IP` and `AGENT_PUBLIC_IP` as workflow inputs; it reads `KNOWN_HOSTS` and `SSH_PRIVATE_KEY` from secrets.)*

### 7. Test Strict SSH Connections to Both Instances
```bash
ssh -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes \
  -i ~/Downloads/devpupAsia.pem "ubuntu@$MASTER_IP" "hostname && sudo systemctl is-active puppetserver"

ssh -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes \
  -i ~/Downloads/devpupAsia.pem "ubuntu@$AGENT_IP" "hostname && sudo docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'"
```

### 8. Confirm the Self-Hosted Runner Is Online
```bash
ps aux | grep -iE 'Runner\.Listener|actions-runner' | grep -v grep
```
If nothing is returned, start the runner in a dedicated terminal:
```bash
cd ~/actions-runner && ./run.sh
```
Confirm it reports `Listening for Jobs` (and shows **Idle** / green under **GitHub → Settings → Actions → Runners**).

### 9. Trigger or Rerun the GitHub Actions Workflow
- Go to **GitHub → Actions → CI/CD Pipeline — Build, Test & Publish to GHCR**.
- Open the cancelled/failed workflow run → click **Re-run jobs → Re-run failed jobs** (or **Re-run all jobs**). Re-running reads the updated `production` environment secrets (`MASTER_PUBLIC_IP`, `AGENT_PUBLIC_IP`, `KNOWN_HOSTS`).
- When complete, verify the portal and health endpoint:
```bash
curl -sf "http://${AGENT_IP}:5001/health" && echo ""
echo "Portal URL: http://${AGENT_IP}:5001/"
```

---

## D. Normal Deployment Procedure When IPs Have NOT Changed

If your EC2 instances are still running (same public IPs) and your Mac's public IP has not changed, all you do after pushing code to `main` is:

| Action | Required? | Notes |
|---|---|---|
| Update GitHub secrets (`MASTER_PUBLIC_IP`, `AGENT_PUBLIC_IP`, `KNOWN_HOSTS`) | **No** | Existing IPs and host keys are still valid. |
| Change `~/.ssh/known_hosts` | **No** | Already verified. |
| Change AWS Security Group rules | **No** | Only check if your Mac's ISP IP changed. |
| Restart the Mac self-hosted runner | **No** *(must be running)* | Just make sure `~/actions-runner/run.sh` is still running in its terminal. |
| Manually SSH into EC2 instances | **No** | `ci-cd.yml` runs `orchestrate-phase4.sh --ssh-deploy-app` automatically. |
| Run Terraform | **No** | Infrastructure is unchanged. |
| Manually rerun GitHub Actions | **No** | Pushing to `main` automatically runs `ci` → `docker` (GHCR) → `deploy_app` (Mac runner → Puppet Master → Puppet Agent). |

*(Only click **Re-run failed jobs** if `deploy_app` failed or was cancelled while the runner was offline or your Mac IP needed updating.)*

---

## E. Troubleshooting

| Symptom / Error | Root Cause | Safe Fix |
|---|---|---|
| **`ssh` / `nc` connection timed out** (`Operation timed out` on port `22`) | 1) Your Mac's public IP changed (`curl -4 -s https://checkip.amazonaws.com`), or<br>2) EC2 instances are `stopped`, or<br>3) You used an old EC2 public IP. | Verify instances are `running` and confirm their IPs (`aws ec2 describe-instances`), then update port `22` in both Security Groups to your current `${MY_IP}/32`. |
| **`Host key verification failed` / `not found in known_hosts`** | Target IP is missing from `~/.ssh/known_hosts` (manual SSH) or `secrets.KNOWN_HOSTS` (GitHub Actions). | Run Step C.4 to scan & verify SHA256 fingerprints, then update `~/.ssh/known_hosts` and/or GitHub secret `KNOWN_HOSTS`. Never disable `StrictHostKeyChecking`. |
| **`WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!`** | Either a new host key sits at that IP (e.g., AWS reassigned an IP you visited earlier, or an instance was rebuilt) or MitM interception. | Compare `ssh-keyscan` SHA256 fingerprints against the trusted Master (`eRNvGa...`) / Agent (`05Azov...`) fingerprints or EC2 console output. Only after confirming identity, remove only that stale IP (`ssh-keygen -R "<IP>"`) and re-add the verified key. |
| **`ssh-keyscan` returns no keys / `<file> is not a public key file`** | 1) Shell variable (`"$MASTER_IP"` / `"$AGENT_IP"`) was **unset/empty** in the current terminal (shell creates a `0`-byte file), or<br>2) Port `22` is blocked by Security Group. | Check `echo "$MASTER_IP" "$AGENT_IP"` and test `nc -zv -w 5 "$MASTER_IP" 22` first. Note: passing an unset variable to `ssh-keyscan` outputs 0 bytes cleanly with no error until `ssh-keygen -lf` reads the empty file. |
| **Empty temporary `known_hosts` file** (`/tmp/github_known_hosts` is `0` bytes) | Same as above — unset `$MASTER_IP` / `$AGENT_IP` or port `22` timeout overwrote/created an empty file. | Delete the 0-byte file, ensure variables and port `22` work, rerun Step C.4, and confirm `ls -lh /tmp/github_known_hosts` is non-zero (~2.6 KB for 2 hosts) before copying to GitHub. |
| **`deploy_app` job fails in GitHub Actions** | Missing/stale `MASTER_PUBLIC_IP`, `AGENT_PUBLIC_IP`, or `KNOWN_HOSTS` in `production` env; runner Mac IP blocked by SG port `22`; or Puppet catalog / container health check failed (triggers automatic rollback). | Inspect the `Verify SSH Prerequisites and EC2 Reachability` and `Deploy Durable Version` logs in GitHub Actions. Fix IP/SG/`KNOWN_HOSTS` if preflight failed, then click **Re-run failed jobs**. |
| **Self-hosted runner is offline** (`Job is waiting for a runner...`) | Mac slept, rebooted, or `~/actions-runner/run.sh` was closed (`Ctrl+C`). | Open a terminal on the MacBook Air M2 and run `cd ~/actions-runner && ./run.sh`. Keep power/sleep disabled while deploying. |
| **Mac public IP changes again mid-session** | Mobile hotspot / ISP DHCP lease rotated. | Run `MY_IP=$(curl -4 -s https://checkip.amazonaws.com)` and update Security Group port `22` (and `80` if needed) to `${MY_IP}/32`, then re-run the failed job. |

---

## F. Cost-Saving Shutdown & Startup Procedure

To pause AWS EC2 compute charges without destroying your Puppet Master, Puppet CA certificates, Nagios setup, or persistent SQLite volume (`/opt/lostandfound/data`):

### Stopping Instances (Preserve Everything)
```bash
aws ec2 stop-instances \
  --region ap-south-1 \
  --instance-ids i-036ece70d76db56dd i-01d7bc4b4817c7b5b

aws ec2 wait instance-stopped \
  --region ap-south-1 \
  --instance-ids i-036ece70d76db56dd i-01d7bc4b4817c7b5b
```
- **Do NOT** run `terraform destroy` or delete EBS volumes (`vol-0cc065c8b68cb6b15`, `vol-05fc37db0fec2f7e0`). Stopping stops EC2 hourly compute billing while retaining both encrypted 16 GiB volumes and the `lostandfound` Docker container/DB.

### Starting Instances Again
```bash
aws ec2 start-instances \
  --region ap-south-1 \
  --instance-ids i-036ece70d76db56dd i-01d7bc4b4817c7b5b

aws ec2 wait instance-running \
  --region ap-south-1 \
  --instance-ids i-036ece70d76db56dd i-01d7bc4b4817c7b5b
```
Immediately after startup:
1. Run **Section C** (EC2 public IPs always change after stop/start, so `MASTER_PUBLIC_IP`, `AGENT_PUBLIC_IP`, and `KNOWN_HOSTS` in GitHub `production` secrets **must** be refreshed, plus SG port `22` if your Mac IP changed).
2. Confirm Puppet services and the app container came back healthy (`sudo systemctl is-active puppetserver`, `sudo docker ps`, `curl -sf http://<AGENT_PUBLIC_IP>:5001/health`).

---

## G. Terraform Safety Warning

> [!CAUTION]
> **DO NOT run `terraform apply` in `terraform-puppet-nagios-tf/` blindly.**

A prior `terraform plan` proposed **replacing (`-/+` destroy and recreate)** both `aws_instance.master` and `aws_instance.agent` for two reasons:
1. **`data.aws_ami.ubuntu` drift:** Terraform's AMI data source resolves the newest Canonical Ubuntu 24.04 AMI ID (`ami-09d8c1e69d114dbf7` → newer AMI), which **forces instance replacement**.
2. **`admin_cidr` in Master `user_data`:** `terraform-puppet-nagios-tf/compute.tf` (lines 33–43) passes `var.admin_cidr` into `master-bootstrap.sh` with `user_data_replace_on_change = true`, so editing `admin_cidr` in `terraform.tfvars` also **forces replacement of the Puppet Master instance**.

Applying that plan would **destroy both EC2 instances and their root EBS volumes**, wiping the Puppet Server CA, signed `puppet-agent` certificates, Puppet Hiera state, Nagios configuration, and `/opt/lostandfound/data` SQLite data.

- Keep managing stop/start IPs and emergency Security Group CIDR updates directly via AWS Console / AWS CLI as documented in Section C.
- Never execute `terraform apply` or `terraform destroy` unless you explicitly intend to rebuild the entire environment from Phase 3 and have verified the full `terraform plan` output shows zero unintended replacements.
