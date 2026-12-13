# Caddy with the deSEC module, for the Let's Encrypt certificate's DNS challenge (see Caddyfile).
# Both versions are pinned, so that a rebuild gives the same Caddy; update them on purpose (both
# image tags together; the module's releases: github.com/caddy-dns/desec/tags).
FROM caddy:2.11.9-builder AS builder
RUN xcaddy build --with github.com/caddy-dns/desec@v1.1.0

FROM caddy:2.11.9
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
COPY Caddyfile /etc/caddy/Caddyfile
