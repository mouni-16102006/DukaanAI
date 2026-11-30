FROM node:24-slim

WORKDIR /app

COPY package.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

RUN npm --prefix backend install --omit=dev && npm --prefix frontend install

COPY . .

RUN npm --prefix frontend run build && node database/seed.js

ENV HOST=0.0.0.0
ENV DATABASE_PATH=/app/database/dukaanai.sqlite

EXPOSE 4000

CMD ["npm", "start"]
