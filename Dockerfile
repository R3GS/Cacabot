FROM node:20-alpine AS builder
WORKDIR /app
RUN apk add --no-cache git python3 make g++ cairo-dev pango-dev jpeg-dev giflib-dev fontconfig freetype-dev ttf-dejavu ttf-freefont
COPY package*.json .
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
COPY . .
# Capturer le HEAD du checkout au build, sans dépendre de l'API GitHub.
# Si le contexte ne contient pas .git, un SHA fourni explicitement au build reste possible.
ARG CACABOT_DEPLOY_COMMIT
RUN (git rev-parse --verify HEAD 2>/dev/null || printf '%s\n' "$CACABOT_DEPLOY_COMMIT") > /app/.cacabot-deploy-commit
RUN mkdir -p /usr/share/fonts && (cp Assets/Fonts/*.[ot]tf /usr/share/fonts/ 2>/dev/null || true) && fc-cache -fv
ENV NODE_ENV=production
CMD [ "node", "index.js" ]
