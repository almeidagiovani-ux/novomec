\getenv app_password APP_DB_PASSWORD
CREATE ROLE :"app_user" LOGIN PASSWORD :'app_password';
ALTER DATABASE :"database_name" OWNER TO :"app_user";
GRANT ALL ON SCHEMA public TO :"app_user";
