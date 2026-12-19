# https://contributors.home-assistant.io/apps/guides/dockerfile/
#
# Minimal wrapper: the official Wiki.js 3 image is used as-is. All this adds is a
# small start script that turns the app options into a Wiki.js config file kept
# under /data, then starts Wiki.js as the image's own unprivileged user.
ARG BUILD_FROM=ghcr.io/requarks/wiki:3.10.2
FROM ${BUILD_FROM}

# The upstream image ends as `node`; the start script needs root to prepare /data
# and then drops back to `node` before Wiki.js starts.
USER root

COPY rootfs /

ENV CONFIG_FILE=/data/wiki/config.yml \
    DB_PASS_FILE=/data/wiki/db_pass

# Keep the upstream ENTRYPOINT (tini); replace only the command.
CMD ["/usr/local/bin/wikijs-ha-start"]

LABEL \
    org.opencontainers.image.title="Home Assistant App: Wiki.js 3" \
    org.opencontainers.image.description="Wiki.js 3, the next generation open source wiki." \
    org.opencontainers.image.source="https://github.com/nuditarian/ha-app-wikijs3" \
    org.opencontainers.image.licenses="Apache License 2.0"
