FROM quay.io/keycloak/keycloak:26.0 AS builder

ENV KC_DB=postgres
ENV KC_HEALTH_ENABLED=true
ENV KC_METRICS_ENABLED=false
ENV KC_HTTP_ENABLED=true
ENV KC_PROXY_HEADERS=xforwarded

RUN /opt/keycloak/bin/kc.sh build

FROM quay.io/keycloak/keycloak:26.0

COPY --from=builder /opt/keycloak/ /opt/keycloak/
COPY realm.prod.json /opt/keycloak/data/import/realm.json
COPY --chmod=755 entrypoint.sh /opt/keycloak/entrypoint.sh

# Keep JVM memory within Render Free's 512 MB limit.
ENV JAVA_OPTS_APPEND="-Xms128m -Xmx256m -XX:MaxMetaspaceSize=128m"
ENV KC_DB=postgres
ENV KC_DB_SCHEMA=keycloak
ENV KC_HEALTH_ENABLED=true
ENV KC_HTTP_ENABLED=true
ENV KC_PROXY_HEADERS=xforwarded

EXPOSE 8080

ENTRYPOINT ["/opt/keycloak/entrypoint.sh"]
