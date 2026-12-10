FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js format.js mealSlots.js nameMatches.js ./

EXPOSE 3100

CMD ["node", "server.js"]
