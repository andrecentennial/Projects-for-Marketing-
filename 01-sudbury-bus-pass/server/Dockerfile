FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
USER node
EXPOSE 4000
HEALTHCHECK CMD wget -qO- http://localhost:${PORT:-4000}/api/health || exit 1
CMD ["npm", "start"]
