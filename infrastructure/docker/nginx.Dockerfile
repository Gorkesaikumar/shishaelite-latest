FROM nginx:1.27-alpine

RUN rm /etc/nginx/conf.d/default.conf
COPY infrastructure/nginx/nginx.conf /etc/nginx/nginx.conf
COPY infrastructure/nginx/conf.d/default.conf /etc/nginx/conf.d/default.conf
