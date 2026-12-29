FROM node:20-alpine

WORKDIR /app

# Chromium makes the PDF files (src/lib/pdf.ts); tini clears the processes it leaves behind.
RUN apk add --no-cache chromium ttf-dejavu tini

COPY package*.json ./
RUN npm ci

COPY . .

RUN npx prisma generate
RUN npm run build

# Next.js standalone does not copy static/public assets automatically.
RUN mkdir -p .next/standalone/.next \
    && cp -r .next/static .next/standalone/.next/static \
    && cp -r public .next/standalone/public

ENV NODE_ENV=production
# Listen on every address: Docker sets HOSTNAME to the container, and the PDF maker opens 127.0.0.1.
ENV HOSTNAME=0.0.0.0

EXPOSE 3000

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["npm", "run", "start"]