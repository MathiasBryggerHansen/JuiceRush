#!/usr/bin/env bash
# Invoked over SSH by deploy-juicerush.ps1.
set -euo pipefail
archive=$1
digest=$2
revision=$3
mode=$4
host=juicerush.fabulari.dk
root=/var/www/juicerush
config=/etc/caddy/Caddyfile
umask 022

[[ $revision =~ ^[0-9a-f]{40}$ ]]
printf '%s  %s\n' "$digest" "$archive" | sha256sum --check -
if [[ $mode == setup ]]; then
    mkdir -p "$root/releases"
fi
cd "$root"
exec 9>.deploy.lock
flock -n 9 || { echo 'Another deployment is running.' >&2; exit 1; }

if [[ $mode == setup ]]; then
    systemctl is-active --quiet caddy
    if ! grep -Fq "$host" "$config"; then
        backup="$config.before-juicerush.$(date +%s)"
        cp -p "$config" "$backup"
        candidate=$(mktemp /etc/caddy/juicerush.XXXXXXXX)
        cp -p "$config" "$candidate"
        cat >> "$candidate" <<'CADDY'

juicerush.fabulari.dk {
    root * /var/www/juicerush/current
    encode zstd gzip
    file_server
}
CADDY
        if ! caddy validate --config "$candidate" --adapter caddyfile; then
            rm -f "$candidate"
            exit 1
        fi
        mv "$candidate" "$config"
        if ! systemctl reload caddy; then
            cp -p "$backup" "$config"
            systemctl reload caddy
            exit 1
        fi
        echo "Added $host to Caddy. Backup saved at $backup."
    fi
fi

previous=$(readlink current || true)
release=$(mktemp -d "releases/$revision.XXXXXXXX")
cleanup() {
    rm -f .next
    if [[ $(readlink current || true) != "$release" ]]; then
        rm -rf -- "$release"
    fi
}
trap cleanup EXIT
tar -xzf "$archive" --no-same-owner -C "$release"
chmod -R u=rwX,go=rX "$release"
test -s "$release/index.html"
entry=$(grep -oE '/assets/index-[a-zA-Z0-9_-]+\.js' "$release/index.html" | head -1)
test -s "$release$entry"
printf '%s\n' "$revision" > "$release/revision.txt"

activate() {
    ln -sfn "$1" .next
    mv -Tf .next current
}
activate "$release"
if [[ $mode == setup && -z $previous ]] && ! getent ahosts "$host" >/dev/null; then
    echo "Installed $revision. DNS pending for $host. HTTPS has not been verified."
    exit 0
fi

for attempt in {1..10}; do
    if curl -fsS --max-time 5 "https://$host/" | cmp -s - current/index.html &&
       curl -fsS --max-time 5 "https://$host$entry" | cmp -s - "current$entry"; then
        echo "Verified $revision at https://$host/"
        # Retain exactly one rollback release alongside the live version.
        for dir in releases/*; do
            [[ $dir =~ ^releases/[0-9a-f]{40}\.[a-zA-Z0-9]{8}$ ]] || continue
            if [[ $dir != "$release" && $dir != "$previous" ]]; then rm -rf -- "$dir"; fi
        done
        exit 0
    fi
    sleep 3
done
if [[ -n $previous ]]; then
    activate "$previous"
    echo 'Restored the previous release.' >&2
else
    rm -f current
fi
echo "HTTPS verification failed for $host." >&2
exit 1
