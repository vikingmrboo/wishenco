FROM php:8.6-fpm-alpine

RUN apk add --no-cache \
    git \
    curl \
    libpq \
    postgresql-dev \
    unzip \
    libzip \
    libpng \
    libjpeg-turbo \
    freetype \
    libzip-dev \
    icu-libs \
    icu-dev \
    oniguruma-dev \
    linux-headers \
&& apk add --no-cache --virtual .build-deps \
    libpng-dev \
    libjpeg-turbo-dev \
    freetype-dev \
    pkgconf
RUN mkdir -p /usr/src/php/ext/redis \
      && curl -fsSL https://github.com/phpredis/phpredis/archive/refs/heads/master.tar.gz \
         | tar xvz -C /usr/src/php/ext/redis --strip 1
RUN docker-php-ext-configure intl \
  && docker-php-ext-configure gd --with-freetype --with-jpeg \
  && docker-php-ext-install \
      redis \
      gd \
      zip \
      intl \
      pdo_pgsql \
      mbstring \
      pcntl \
      bcmath \
  && apk del --no-cache libzip-dev icu-dev postgresql-dev linux-headers

WORKDIR /var/www/html

COPY --from=composer:latest /usr/bin/composer /usr/bin/composer

COPY . .

RUN composer install --no-interaction --prefer-dist --optimize-autoloader

CMD ["php-fpm"]
