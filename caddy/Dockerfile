# Caddy with the deSEC module, for the Let's Encrypt certificate's DNS challenge (see Caddyfile).
FROM caddy:2-builder AS builder
RUN xcaddy build --with github.com/caddy-dns/desec

FROM caddy:2
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
COPY Caddyfile /etc/caddy/Caddyfile
