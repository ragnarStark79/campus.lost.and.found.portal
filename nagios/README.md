# Phase 6 — Nagios Core 4 & NRPE Monitoring (Puppet-Managed)

Per our finalized Phase 6 architectural decision (**Option 1: Puppet-Managed Nagios**), Nagios Core 4 and NRPE are **not** deployed via standalone ad-hoc SSH scripts. Instead, they are declaratively installed, hardened, and maintained through Puppet 8 modules in `puppet/`:

- **Nagios Server Module (Master — `10.30.1.10`):** `puppet/modules/nagios_server/`
  - Installs `nagios4`, `nagios4-cgi`, `nagios-nrpe-plugin`, `monitoring-plugins-basic`, `apache2`, and `apache2-utils`.
  - Configures Apache2 CGI + HTTP Digest authentication (`/nagios4/`, `/etc/nagios4/htdigest.users`).
  - Manages Nagios templates, commands, hosts (`puppet-master`, `puppet-agent`), and all 9 monitoring service checks under `/etc/nagios4/conf.d/`.
- **NRPE Client Module (Agent — `10.30.2.10`):** `puppet/modules/nrpe_client/`
  - Installs `nagios-nrpe-server` and `monitoring-plugins-basic`.
  - Binds NRPE strictly to the Agent's private VPC IP (`10.30.2.10:5666`), restricts `allowed_hosts` to Master (`10.30.1.10`) and Agent (`10.30.2.10`), and disables arbitrary arguments (`dont_blame_nrpe=0`).
  - Installs root-owned helper scripts (`check_memory.sh`, `check_docker_daemon.sh`, `check_lostandfound_container.sh`) with narrowly scoped zero-argument `sudoers` rules (never adding `nagios` to the `docker` group).
- **Node Classification & Hiera Configuration:**
  - `puppet/manifests/site.pp` includes `nagios_server` on `node 'puppet-master'` and `nrpe_client` on `node 'puppet-agent'`.
  - `puppet/data/common.yaml` holds environment-specific IPs, ports, and WARNING/CRITICAL thresholds.
