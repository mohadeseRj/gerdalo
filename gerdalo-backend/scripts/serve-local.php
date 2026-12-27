<?php

use Symfony\Component\Process\Process;

require dirname(__DIR__).'/vendor/autoload.php';

$root = dirname(__DIR__);
$port = $argv[1] ?? '8000';
if (!ctype_digit($port) || (int) $port < 1 || (int) $port > 65535) {
    fwrite(STDERR, "Invalid local server port.\n");
    exit(1);
}

$command = [PHP_BINARY];
if (!extension_loaded('Zend OPcache')) {
    $command[] = '-d';
    $command[] = 'zend_extension=opcache';
}
array_push($command,
    '-d', 'opcache.enable=1',
    '-d', 'opcache.enable_cli=1',
    '-d', 'opcache.validate_timestamps=1',
    '-d', 'opcache.revalidate_freq=0',
    '-S', "localhost:$port",
    $root.'/vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php'
);

$server = new Process($command, $root.'/public');
$server->setTimeout(null);
exit($server->run(static function ($type, $output) {
    fwrite($type === Process::ERR ? STDERR : STDOUT, $output);
}));
