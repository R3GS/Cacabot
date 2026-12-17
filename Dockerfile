FROM node:20-alpine AS builder
WORKDIR /app
RUN apk add --no-cache git python3 make g++ cairo-dev pango-dev jpeg-dev giflib-dev fontconfig freetype-dev ttf-dejavu ttf-freefont
COPY package*.json .
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
COPY . .
RUN mkdir -p /usr/share/fonts && (cp Assets/Fonts/*.[ot]tf /usr/share/fonts/ 2>/dev/null || true) && fc-cache -fv
ENV NODE_ENV=production
CMD [ "node", "index.js" ]
