# @summary Installs and configures a hardened Nagios NRPE daemon on Puppet Agent (Ubuntu 24.04 LTS).
#
# Restricts NRPE to the Agent's private VPC interface and Nagios Master IP,
# disables arbitrary command arguments (dont_blame_nrpe=0), avoids adding the
# nagios user to the docker group, and uses narrowly scoped root-owned plugins
# with zero-argument sudoers rules for Docker/systemd checks.
#
# @param server_address Private IPv4 address NRPE binds to on the Agent.
# @param server_port TCP port NRPE listens on (matches Terraform agent_nrpe rule).
# @param allowed_hosts List of IPv4 addresses permitted to query NRPE (Master + Agent private IP).
# @param load_warning CPU load warning thresholds (1m,5m,15m) for t3.small (2 vCPU).
# @param load_critical CPU load critical thresholds (1m,5m,15m) for t3.small (2 vCPU).
# @param disk_warning_pct Free disk percentage warning threshold (e.g. '20%').
# @param disk_critical_pct Free disk percentage critical threshold (e.g. '10%').
# @param data_dir Persistent application data path monitored on the Agent.
# @param mem_warning_pct Used memory percentage warning threshold.
# @param mem_critical_pct Used memory percentage critical threshold.
# @param app_service_name Systemd unit name managing the Flask container.
# @param app_container_name Docker container name running the Flask portal.
class nrpe_client (
  String[1]              $server_address     = '10.30.2.10',
  Integer[1, 65535]      $server_port        = 5666,
  Array[String[1], 1]    $allowed_hosts      = ['10.30.1.10', '10.30.2.10'],
  String[1]              $load_warning       = '2.0,1.5,1.0',
  String[1]              $load_critical      = '4.0,3.0,2.0',
  String[1]              $disk_warning_pct   = '20%',
  String[1]              $disk_critical_pct  = '10%',
  String[1]              $data_dir           = '/opt/lostandfound/data',
  Integer[1, 99]         $mem_warning_pct    = 80,
  Integer[1, 99]         $mem_critical_pct   = 90,
  String[1]              $app_service_name   = 'lostandfound',
  String[1]              $app_container_name = 'lostandfound_web',
) {
  if $mem_warning_pct >= $mem_critical_pct {
    fail("nrpe_client: mem_warning_pct (${mem_warning_pct}) must be strictly less than mem_critical_pct (${mem_critical_pct}).")
  }

  # ── 1. Ubuntu 24.04 NRPE & Monitoring Plugin Packages ───────────────────────
  $nrpe_packages = [
    'nagios-nrpe-server',
    'monitoring-plugins-basic',
  ]

  package { $nrpe_packages:
    ensure => installed,
  }

  # ── 2. Root-Owned Custom Monitoring Plugins (No Docker Group for nagios) ───
  file { '/usr/local/lib/nagios':
    ensure => directory,
    owner  => 'root',
    group  => 'root',
    mode   => '0755',
  }

  file { '/usr/local/lib/nagios/plugins':
    ensure  => directory,
    owner   => 'root',
    group   => 'root',
    mode    => '0755',
    require => File['/usr/local/lib/nagios'],
  }

  file { '/usr/local/lib/nagios/plugins/check_memory.sh':
    ensure  => file,
    owner   => 'root',
    group   => 'root',
    mode    => '0755',
    source  => 'puppet:///modules/nrpe_client/check_memory.sh',
    require => File['/usr/local/lib/nagios/plugins'],
  }

  file { '/usr/local/lib/nagios/plugins/check_docker_daemon.sh':
    ensure  => file,
    owner   => 'root',
    group   => 'root',
    mode    => '0755',
    source  => 'puppet:///modules/nrpe_client/check_docker_daemon.sh',
    require => File['/usr/local/lib/nagios/plugins'],
  }

  file { '/usr/local/lib/nagios/plugins/check_lostandfound_container.sh':
    ensure  => file,
    owner   => 'root',
    group   => 'root',
    mode    => '0755',
    content => epp('nrpe_client/check_lostandfound_container.sh.epp', {
      'container_name' => $app_container_name,
      'service_name'   => $app_service_name,
    }),
    require => File['/usr/local/lib/nagios/plugins'],
  }

  # ── 3. Narrowly Scoped Zero-Argument Sudoers Rules for Docker Checks ───────
  file { '/etc/sudoers.d/nagios-nrpe-lostandfound':
    ensure       => file,
    owner        => 'root',
    group        => 'root',
    mode         => '0440',
    content      => epp('nrpe_client/sudoers_nrpe.epp', {}),
    validate_cmd => '/usr/sbin/visudo -cf %',
    require      => [
      Package['nagios-nrpe-server'],
      File['/usr/local/lib/nagios/plugins/check_docker_daemon.sh'],
      File['/usr/local/lib/nagios/plugins/check_lostandfound_container.sh'],
    ],
  }

  # ── 4. Hardened NRPE Daemon & Explicit Command Definitions ──────────────────
  file { '/etc/nagios/nrpe.d':
    ensure  => directory,
    owner   => 'root',
    group   => 'root',
    mode    => '0755',
    require => Package['nagios-nrpe-server'],
  }

  file { '/etc/nagios/nrpe.cfg':
    ensure  => file,
    owner   => 'root',
    group   => 'root',
    mode    => '0644',
    content => epp('nrpe_client/nrpe.cfg.epp', {
      'allowed_hosts'  => $allowed_hosts,
      'server_address' => $server_address,
      'server_port'    => $server_port,
    }),
    require => Package['nagios-nrpe-server'],
    notify  => Service['nagios-nrpe-server'],
  }

  file { '/etc/nagios/nrpe.d/lostandfound.cfg':
    ensure  => file,
    owner   => 'root',
    group   => 'root',
    mode    => '0644',
    content => epp('nrpe_client/lostandfound_nrpe.cfg.epp', {
      'data_dir'          => $data_dir,
      'disk_critical_pct' => $disk_critical_pct,
      'disk_warning_pct'  => $disk_warning_pct,
      'load_critical'     => $load_critical,
      'load_warning'      => $load_warning,
      'mem_critical_pct'  => $mem_critical_pct,
      'mem_warning_pct'   => $mem_warning_pct,
    }),
    require => [
      File['/etc/nagios/nrpe.d'],
      File['/usr/local/lib/nagios/plugins/check_memory.sh'],
      File['/usr/local/lib/nagios/plugins/check_docker_daemon.sh'],
      File['/usr/local/lib/nagios/plugins/check_lostandfound_container.sh'],
      File['/etc/sudoers.d/nagios-nrpe-lostandfound'],
    ],
    notify  => Service['nagios-nrpe-server'],
  }

  # ── 5. Managed NRPE Service ─────────────────────────────────────────────────
  service { 'nagios-nrpe-server':
    ensure  => running,
    enable  => true,
    require => [
      Package['nagios-nrpe-server'],
      File['/etc/nagios/nrpe.cfg'],
      File['/etc/nagios/nrpe.d/lostandfound.cfg'],
    ],
  }
}
