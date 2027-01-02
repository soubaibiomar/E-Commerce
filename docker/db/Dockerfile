FROM mariadb:10.11

# Runs once, in this order, when the data volume is empty.
COPY sql/shopping.sql                        /docker-entrypoint-initdb.d/01-shopping.sql
COPY sql/migrate_enterprise_v2.sql           /docker-entrypoint-initdb.d/02-enterprise.sql
COPY sql/migrate_production_readiness.sql    /docker-entrypoint-initdb.d/03-production.sql
COPY sql/migrate_contract_schema.sql         /docker-entrypoint-initdb.d/04-contract.sql
COPY sql/migrate_identity_and_sessions.sql   /docker-entrypoint-initdb.d/05-identity.sql
COPY sql/migrate_auth_and_ops.sql            /docker-entrypoint-initdb.d/06-staff.sql
COPY sql/migrate_chat_messages.sql           /docker-entrypoint-initdb.d/07-chat.sql
COPY sql/migrate_bundles.sql                 /docker-entrypoint-initdb.d/08-bundles.sql
COPY sql/migrate_fraud_and_forecasting.sql   /docker-entrypoint-initdb.d/09-fraud.sql
COPY sql/migrate_shipping.sql                /docker-entrypoint-initdb.d/10-shipping.sql
COPY sql/seed_catalog_48_products.sql        /docker-entrypoint-initdb.d/11-catalogue.sql
COPY sql/migrate_storefront.sql              /docker-entrypoint-initdb.d/12-storefront.sql
COPY sql/migrate_delivery.sql                /docker-entrypoint-initdb.d/13-delivery.sql
