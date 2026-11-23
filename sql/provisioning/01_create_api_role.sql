
\set ON_ERROR_STOP on

SELECT current_database() = 'ecommerce_dw' AS expected_database \gset

\if :expected_database
\echo 'Target database confirmed.'
\else
\echo 'STOP: unexpected database.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT rolsuper AS authorized_superuser
FROM pg_roles
WHERE rolname = current_user
\gset

\if :authorized_superuser
\echo 'Authorized superuser confirmed.'
\else
\echo 'STOP: superuser required.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname = 'ecommerce_api_readonly'
) AS api_role_exists \gset

\if :api_role_exists
\echo 'STOP: role already exists.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

BEGIN;

CREATE ROLE ecommerce_api_readonly
    NOLOGIN
    NOINHERIT
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS
    PASSWORD NULL;

ALTER ROLE ecommerce_api_readonly
    IN DATABASE ecommerce_dw
    SET default_transaction_read_only = 'on';

ALTER ROLE ecommerce_api_readonly
    IN DATABASE ecommerce_dw
    SET statement_timeout = '5s';

ALTER ROLE ecommerce_api_readonly
    IN DATABASE ecommerce_dw
    SET lock_timeout = '2s';

ALTER ROLE ecommerce_api_readonly
    IN DATABASE ecommerce_dw
    SET idle_in_transaction_session_timeout = '30s';

COMMIT;
