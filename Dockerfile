# VoiceBox API container.
# Built for Back4App Web Deployment (free tier, no credit card, WebSocket support).
# Build context is the repository root; the API lives in server/.
FROM node:20-alpine

WORKDIR /app

COPY server/package*.json ./
RUN npm ci --omit=dev

COPY server/ ./

ENV NODE_ENV=production
EXPOSE 4000

# Migrations and the seed run inside the container, so DATABASE_URL never leaves
# the host. The seed skips a database that already has users.
CMD ["sh", "-c", "npm run migrate && npm run seed && npm start"]
