
\set ON_ERROR_STOP on

SELECT current_database() = 'ecommerce_dw' AS expected_database \gset
\if :expected_database
\echo 'Target database confirmed.'
\else
\echo 'STOP: connected database is not ecommerce_dw.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT current_user = 'ecommerce_user' AS expected_executor \gset
\if :expected_executor
\echo 'Object owner confirmed.'
\else
\echo 'STOP: grants must be executed by ecommerce_user.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname = 'ecommerce_api_readonly'
) AS api_role_exists \gset

\if :api_role_exists
\echo 'Target role exists.'
\else
\echo 'STOP: target role does not exist.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT (
    NOT rolcanlogin
    AND NOT rolsuper
    AND NOT rolcreatedb
    AND NOT rolcreaterole
    AND NOT rolreplication
    AND NOT rolbypassrls
    AND NOT rolinherit
) AS safe_staged_role
FROM pg_roles
WHERE rolname = 'ecommerce_api_readonly'
\gset

\if :safe_staged_role
\echo 'Staged NOLOGIN role attributes confirmed.'
\else
\echo 'STOP: target role attributes are not the approved staged state.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT NOT EXISTS (
    SELECT 1
    FROM pg_auth_members AS m
    JOIN pg_roles AS member ON member.oid = m.member
    JOIN pg_roles AS parent ON parent.oid = m.roleid
    WHERE member.rolname = 'ecommerce_api_readonly'
       OR parent.rolname = 'ecommerce_api_readonly'
) AS no_memberships \gset

\if :no_memberships
\echo 'No memberships confirmed.'
\else
\echo 'STOP: unexpected role membership detected.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

BEGIN;

GRANT CONNECT
    ON DATABASE ecommerce_dw
    TO ecommerce_api_readonly;

GRANT USAGE
    ON SCHEMA analytics
    TO ecommerce_api_readonly;

GRANT SELECT ON
    analytics.vw_global_kpis,
    analytics.vw_monthly_sales,
    analytics.vw_category_sales,
    analytics.vw_seller_performance,
    analytics.vw_delivery_performance,
    analytics.vw_customer_satisfaction,
    analytics.vw_delivery_satisfaction
    TO ecommerce_api_readonly;

COMMIT;
