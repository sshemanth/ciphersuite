# Build before deployment; scan/sign and replace manifest image with its immutable digest.
# No realm/client/database secrets belong in build arguments or image layers.
FROM quay.io/keycloak/keycloak:26.6.0 AS builder
ENV KC_DB=postgres
ENV KC_HEALTH_ENABLED=true
RUN /opt/keycloak/bin/kc.sh build

FROM quay.io/keycloak/keycloak:26.6.0
COPY --from=builder /opt/keycloak/ /opt/keycloak/
USER 1000
ENTRYPOINT ["/opt/keycloak/bin/kc.sh"]
CMD ["start", "--optimized"]
