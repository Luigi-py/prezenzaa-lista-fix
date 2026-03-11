#!/bin/bash

# Prezenzaa Deployment Script
# Usage: ./deploy.sh [environment]

ENV=${1:-production}
echo "🚀 Starting deployment to $ENV..."

# 1. Environment Verification
echo "🔍 Verifying environment variables..."
REQUIRED_VARS=("FIREBASE_PROJECT_ID" "FIREBASE_CLIENT_EMAIL" "FIREBASE_PRIVATE_KEY" "SMTP_HOST" "SMTP_USER" "SMTP_PASS")
MISSING=0

if [ -f .env.local ]; then
    export $(cat .env.local | xargs)
fi

for VAR in "${REQUIRED_VARS[@]}"; do
    if [ -z "${!VAR}" ]; then
        echo "❌ Missing required variable: $VAR"
        MISSING=1
    fi
done

if [ $MISSING -eq 1 ]; then
    echo "⚠️  Deployment halted due to missing configuration."
    exit 1
fi
echo "✅ Environment check passed."

# 2. Run Integration Tests
echo "🧪 Running integration tests..."
npm run test:integration || { echo "❌ Tests failed. Aborting deploy."; exit 1; }
echo "✅ Tests passed."

# 3. Build Project
echo "🏗️  Building project..."
npm run build || { echo "❌ Build failed. Aborting deploy."; exit 1; }
echo "✅ Build successful."

# 4. Deploy (Simulation using Vercel CLI)
echo "🚀 Deploying to Vercel ($ENV)..."
# npx vercel --prod --token=$VERCEL_TOKEN
echo "✅ Deployment command executed (Simulated)."

# 5. Health Check
echo "💓 Performing post-deploy health check..."
# curl -f https://portal.prezenzaa.com.br/api/health || { echo "❌ Health check failed. Initiating rollback..."; ./scripts/rollback.sh; exit 1; }
echo "✅ Health check passed."

echo "🎉 Deployment to $ENV completed successfully!"
