# @summary Installs and configures Nagios Core 4 with Apache2 CGI dashboard on Puppet Master (Ubuntu 24.04 LTS).
#
# Manages Nagios Core 4 packages, Apache2 integration with HTTP Digest auth,
# and declarative host, service, command, and template configurations for
# monitoring the Campus Lost and Found Portal infrastructure.
#
# @param master_hostname Logical Nagios host name for the Puppet Master node.
# @param master_ip Static private IPv4 of Puppet Master.
# @param agent_hostname Logical Nagios host name for the Puppet Agent node.
# @param agent_ip Static private IPv4 of Puppet Agent.
# @param app_port Host TCP port serving the Flask portal on the Agent.
# @param app_health_uri Health-check URI path on the Flask portal.
# @param app_health_expect Expected substring in the /health JSON payload.
# @param nrpe_port TCP port of NRPE on the Agent.
# @param ping_warning PING warning threshold (rta,pl%).
# @param ping_critical PING critical threshold (rta,pl%).
# @param http_warning HTTP response-time warning threshold in seconds.
# @param http_critical HTTP response-time critical threshold in seconds.
# @param check_interval Normal service check interval in minutes.
# @param retry_interval Retry interval in minutes after a non-OK state.
# @param max_check_attempts Maximum check attempts before hard state.
# @param admin_username Nagios web dashboard username (for Digest realm "Nagios4").
# @param admin_htdigest_line Optional pre-hashed htdigest line supplied via Hiera/Facter (never hardcoded).
class nagios_server (
  String[1]            $master_hostname    = 'puppet-master',
  String[1]            $master_ip          = '10.30.1.10',
  String[1]            $agent_hostname     = 'puppet-agent',
  String[1]            $agent_ip           = '10.30.2.10',
  Integer[1, 65535]    $app_port           = 5001,
  String[1]            $app_health_uri     = '/health',
  String[1]            $app_health_expect  = '"status":"ok"',
  Integer[1, 65535]    $nrpe_port          = 5666,
  String[1]            $ping_warning       = '100.0,20%',
  String[1]            $ping_critical      = '500.0,60%',
  Integer[1, 30]       $http_warning       = 2,
  Integer[1, 60]       $http_critical      = 5,
  Integer[1, 60]       $check_interval     = 1,
  Integer[1, 30]       $retry_interval     = 1,
  Integer[1, 10]       $max_check_attempts = 3,
  String[1]            $admin_username     = 'nagiosadmin',
  Optional[String[1]]  $admin_htdigest_line = $facts['nagios_admin_htdigest'],
) {
  # ── 1. Ubuntu 24.04 Packages (Nagios Core 4, Plugins, NRPE Client, Apache2) ─
  $nagios_packages = [
    'apache2',
    'apache2-utils',
    'nagios4',
    'nagios4-cgi',
    'nagios-nrpe-plugin',
    'monitoring-plugins-basic',
  ]

  package { $nagios_packages:
    ensure => installed,
  }

  # ── 2. Ensure Modular Nagios Configuration Directory Is Loaded ──────────────
  file { '/etc/nagios4/conf.d':
    ensure  => directory,
    owner   => 'root',
    group   => 'nagios',
    mode    => '0755',
    require => Package['nagios4'],
  }

  exec { 'enable_nagios4_conf_d':
    command => '/bin/sh -c \'printf "\n# Managed by Puppet (nagios_server)\ncfg_dir=/etc/nagios4/conf.d\n" >> /etc/nagios4/nagios.cfg\'',
    unless  => '/bin/grep -qE "^[[:space:]]*cfg_dir=/etc/nagios4/conf\.d/?[[:space:]]*$" /etc/nagios4/nagios.cfg',
    require => [
      Package['nagios4'],
      File['/etc/nagios4/conf.d'],
    ],
    notify  => Exec['validate_nagios4_config'],
  }

  # Disable Ubuntu's default sample localhost.cfg (its Swap Usage check fails on
  # swapless AWS EC2 instances and duplicates our Puppet-managed puppet-master host).
  exec { 'disable_nagios4_default_localhost':
    command => '/bin/sed -i \'s|^[[:space:]]*cfg_file=/etc/nagios4/objects/localhost\.cfg$|# Disabled by Puppet (nagios_server): cfg_file=/etc/nagios4/objects/localhost.cfg|\' /etc/nagios4/nagios.cfg',
    onlyif  => '/bin/grep -qE "^[[:space:]]*cfg_file=/etc/nagios4/objects/localhost\.cfg$" /etc/nagios4/nagios.cfg',
    require => Package['nagios4'],
    notify  => Exec['validate_nagios4_config'],
  }

  # ── 3. Declarative Nagios 4 Object Definitions ──────────────────────────────
  file { '/etc/nagios4/conf.d/lostandfound_templates.cfg':
    ensure  => file,
    owner   => 'root',
    group   => 'nagios',
    mode    => '0644',
    content => epp('nagios_server/templates.cfg.epp', {
      'check_interval'     => $check_interval,
      'max_check_attempts' => $max_check_attempts,
      'retry_interval'     => $retry_interval,
    }),
    require => File['/etc/nagios4/conf.d'],
    notify  => Exec['validate_nagios4_config'],
  }

  file { '/etc/nagios4/conf.d/lostandfound_commands.cfg':
    ensure  => file,
    owner   => 'root',
    group   => 'nagios',
    mode    => '0644',
    content => epp('nagios_server/commands.cfg.epp', {
      'nrpe_port' => $nrpe_port,
    }),
    require => File['/etc/nagios4/conf.d'],
    notify  => Exec['validate_nagios4_config'],
  }

  file { '/etc/nagios4/conf.d/lostandfound_hosts.cfg':
    ensure  => file,
    owner   => 'root',
    group   => 'nagios',
    mode    => '0644',
    content => epp('nagios_server/hosts.cfg.epp', {
      'agent_hostname'  => $agent_hostname,
      'agent_ip'        => $agent_ip,
      'master_hostname' => $master_hostname,
      'master_ip'       => $master_ip,
    }),
    require => [
      File['/etc/nagios4/conf.d/lostandfound_templates.cfg'],
      File['/etc/nagios4/conf.d/lostandfound_commands.cfg'],
    ],
    notify  => Exec['validate_nagios4_config'],
  }

  file { '/etc/nagios4/conf.d/lostandfound_services.cfg':
    ensure  => file,
    owner   => 'root',
    group   => 'nagios',
    mode    => '0644',
    content => epp('nagios_server/services.cfg.epp', {
      'agent_hostname'    => $agent_hostname,
      'app_health_expect' => $app_health_expect,
      'app_health_uri'    => $app_health_uri,
      'app_port'          => $app_port,
      'http_critical'     => $http_critical,
      'http_warning'      => $http_warning,
      'master_hostname'   => $master_hostname,
      'ping_critical'     => $ping_critical,
      'ping_warning'      => $ping_warning,
    }),
    require => File['/etc/nagios4/conf.d/lostandfound_hosts.cfg'],
    notify  => Exec['validate_nagios4_config'],
  }

  # Validate complete Nagios 4 configuration before reloading the daemon
  exec { 'validate_nagios4_config':
    command     => '/usr/sbin/nagios4 -v /etc/nagios4/nagios.cfg',
    refreshonly => true,
    require     => [
      Package['nagios4'],
      Package['nagios-nrpe-plugin'],
      Package['monitoring-plugins-basic'],
      Exec['enable_nagios4_conf_d'],
      Exec['disable_nagios4_default_localhost'],
    ],
    notify      => Service['nagios4'],
  }

  # ── 4. Apache2 Integration & HTTP Digest Authentication ─────────────────────
  # Never hardcode plaintext credentials. If a pre-hashed digest line is
  # supplied via Hiera/Facter, Puppet manages htdigest.users with show_diff=false.
  # Otherwise Puppet ensures the file exists with strict 0640 permissions
  # without overwriting manually created credentials (`htdigest -c`).
  if $admin_htdigest_line != undef and $admin_htdigest_line != '' {
    file { '/etc/nagios4/htdigest.users':
      ensure    => file,
      owner     => 'root',
      group     => 'www-data',
      mode      => '0640',
      show_diff => false,
      content   => "${admin_htdigest_line}\n",
      require   => [
        Package['nagios4-cgi'],
        Package['apache2'],
      ],
    }
  } else {
    file { '/etc/nagios4/htdigest.users':
      ensure  => file,
      replace => false,
      owner   => 'root',
      group   => 'www-data',
      mode    => '0640',
      require => [
        Package['nagios4-cgi'],
        Package['apache2'],
      ],
    }
  }

  # Ensure CGI authentication is enabled and admin user is authorized
  exec { 'ensure_nagios4_cgi_auth':
    command => '/bin/sed -i \'s/^use_authentication=.*/use_authentication=1/\' /etc/nagios4/cgi.cfg',
    unless  => '/bin/grep -qE "^use_authentication=1$" /etc/nagios4/cgi.cfg',
    require => Package['nagios4-cgi'],
    notify  => Service['apache2'],
  }

  file { '/etc/apache2/conf-available/nagios4-cgi.conf':
    ensure  => file,
    owner   => 'root',
    group   => 'root',
    mode    => '0644',
    content => epp('nagios_server/nagios4-cgi.conf.epp', {
      'admin_username' => $admin_username,
    }),
    require => [
      Package['apache2'],
      Package['nagios4-cgi'],
      File['/etc/nagios4/htdigest.users'],
    ],
    notify  => Exec['validate_apache2_config'],
  }

  ['cgi', 'rewrite', 'auth_digest'].each |String $apache_mod| {
    exec { "apache2_enmod_${apache_mod}":
      command => "/usr/sbin/a2enmod ${apache_mod}",
      unless  => "/bin/sh -c '/usr/sbin/a2query -q -m ${apache_mod} || ( [ \"${apache_mod}\" = \"cgi\" ] && /usr/sbin/a2query -q -m cgid )'",
      require => Package['apache2'],
      notify  => Exec['validate_apache2_config'],
    }
  }

  exec { 'apache2_enconf_nagios4_cgi':
    command => '/usr/sbin/a2enconf nagios4-cgi',
    creates => '/etc/apache2/conf-enabled/nagios4-cgi.conf',
    require => File['/etc/apache2/conf-available/nagios4-cgi.conf'],
    notify  => Exec['validate_apache2_config'],
  }

  exec { 'validate_apache2_config':
    command     => '/usr/sbin/apache2ctl configtest',
    refreshonly => true,
    require     => Package['apache2'],
    notify      => Service['apache2'],
  }

  # ── 5. Managed System Services ──────────────────────────────────────────────
  service { 'nagios4':
    ensure  => running,
    enable  => true,
    require => [
      Package['nagios4'],
      Exec['enable_nagios4_conf_d'],
      Exec['disable_nagios4_default_localhost'],
      File['/etc/nagios4/conf.d/lostandfound_templates.cfg'],
      File['/etc/nagios4/conf.d/lostandfound_commands.cfg'],
      File['/etc/nagios4/conf.d/lostandfound_hosts.cfg'],
      File['/etc/nagios4/conf.d/lostandfound_services.cfg'],
    ],
  }

  service { 'apache2':
    ensure  => running,
    enable  => true,
    require => [
      Package['apache2'],
      Exec['apache2_enconf_nagios4_cgi'],
      File['/etc/nagios4/htdigest.users'],
    ],
  }
}
