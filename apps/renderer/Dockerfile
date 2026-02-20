FROM node:20-slim

# Install FFmpeg
RUN apt-get update && apt-get install -y \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy shared package first and build it
COPY packages/shared ./packages/shared
WORKDIR /app/packages/shared
RUN npm install && npm run build

# Return to app directory and copy package files
WORKDIR /app
COPY package*.json ./

# Install the local shared package first, then other dependencies
RUN npm install ./packages/shared && npm install

# Copy source code
COPY src ./src
COPY tsconfig.json ./tsconfig.json

# Build TypeScript
RUN npm run build

# Remove dev dependencies after build
RUN npm prune --production

# Expose port
EXPOSE 8080

# Start server
CMD ["node", "lib/index.js"]
