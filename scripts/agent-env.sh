#!/bin/bash
# Getrennte Umgebung für parallele Entwicklung: source scripts/agent-env.sh <name> <port>
export NEXT_DIST_DIR=".next-$1" TEST_DB_NAME="crm_test_$1" PORT="$2" BETTER_AUTH_URL="http://localhost:$2" STORAGE_PATH="./storage/$1"
export OWNER_DATABASE_URL="postgres://crm_owner:dev_owner@localhost:5432/crm_$1" DATABASE_URL="postgres://crm_app:dev_app@localhost:5432/crm_$1" WORKER_DATABASE_URL="postgres://crm_worker:dev_worker@localhost:5432/crm_$1" AUTH_DATABASE_URL="postgres://crm_auth:dev_auth@localhost:5432/crm_$1"
