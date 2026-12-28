FROM eclipse-temurin:21-jdk AS schema-tool
WORKDIR /src
COPY EnsureSchema.java .
RUN javac EnsureSchema.java

FROM quay.io/keycloak/keycloak:26.0 AS builder

ENV KC_DB=postgres
ENV KC_CACHE=local
ENV KC_HEALTH_ENABLED=true
ENV KC_LEGACY_OBSERVABILITY_INTERFACE=true
ENV KC_METRICS_ENABLED=false
ENV KC_HTTP_ENABLED=true
ENV KC_PROXY_HEADERS=xforwarded

RUN /opt/keycloak/bin/kc.sh build

FROM quay.io/keycloak/keycloak:26.0

COPY --from=builder /opt/keycloak/ /opt/keycloak/
COPY --from=schema-tool /src/EnsureSchema.class /opt/keycloak/EnsureSchema.class
COPY realm.prod.json /opt/keycloak/data/import/realm.json
COPY --chmod=755 entrypoint.sh /opt/keycloak/entrypoint.sh

# Keep total RSS (heap + metaspace + GC + native) under Render Free's 512 MiB limit.
ENV JAVA_OPTS_APPEND="-Xms64m -Xmx192m -XX:MaxMetaspaceSize=112m -XX:MaxDirectMemorySize=32m -XX:TieredStopAtLevel=1"
ENV KC_DB=postgres
ENV KC_DB_SCHEMA=keycloak
ENV KC_DB_POOL_INITIAL_SIZE=1
ENV KC_DB_POOL_MIN_SIZE=1
ENV KC_DB_POOL_MAX_SIZE=5
ENV KC_CACHE=local
ENV KC_HEALTH_ENABLED=true
ENV KC_LEGACY_OBSERVABILITY_INTERFACE=true
ENV KC_HTTP_ENABLED=true
ENV KC_HTTP_HOST=0.0.0.0
ENV KC_PROXY_HEADERS=xforwarded

EXPOSE 8080

ENTRYPOINT ["/opt/keycloak/entrypoint.sh"]
