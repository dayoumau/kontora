#!/usr/bin/perl
# Minimal static server for local testing only (binds to localhost): perl serve.pl [port]
use strict; use warnings; use IO::Socket::INET; use File::Basename;
$| = 1; $SIG{PIPE} = 'IGNORE';   # a browser closing a socket early must not kill the server
my $port = $ARGV[0] || 8765; my $root = dirname(__FILE__);
my $srv = IO::Socket::INET->new(LocalAddr => '127.0.0.1', LocalPort => $port, Listen => 50, ReuseAddr => 1) or die "listen: $!";
print "serving $root on http://127.0.0.1:$port\n";
my %T = (html => 'text/html; charset=utf-8', js => 'text/javascript; charset=utf-8', css => 'text/css', json => 'application/json');
while (1) {
  my $c = $srv->accept or next;
  my $ok = eval {
    my $req = <$c>; die "empty request\n" unless defined $req;
    while (defined(my $l = <$c>)) { last if $l =~ /^\r?\n$/ }
    my ($path) = $req =~ m{^GET\s+(\S+)}; $path = '/' unless defined $path; $path =~ s/\?.*//; $path = '/index.html' if $path eq '/';
    $path =~ s/\.\.//g; my $f = "$root$path";
    if (-f $f && open(my $fh, '<:raw', $f)) {
      local $/; my $body = <$fh>; close $fh; my ($ext) = $f =~ /\.(\w+)$/;
      print $c "HTTP/1.1 200 OK\r\nContent-Type: " . ($T{$ext || ''} || 'application/octet-stream') . "\r\nContent-Length: " . length($body) . "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n";
      print $c $body;
    } else { print $c "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"; }
    1;
  };
  print "request error: $@" unless $ok;
  close $c;
}
