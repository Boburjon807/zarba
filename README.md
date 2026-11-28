# ZARBA — спортивный маркетплейс

Магазин спортивных товаров (300 товаров, 12 видов спорта), админ-панель «Тренерская» и REST API в стиле [dummyjson](https://dummyjson.com).

- **Магазин для клиентов** — `index.html` + `store.js` + `store.css`.
- **Админ-панель** — `admin.html` + `admin.js` + `admin.css` (отдельная страница и отдельный код).
- **Общая часть** — `core.js` + `core.css`: работа с базой/сервером, общие стили, окна, просмотр фото с ракурсами.
- **Backend** — `server.js`: Node.js без зависимостей, данные в `data/db.json` (создаётся из `catalog.json` при первом запуске), загрузка фото в `uploads/`.

## Запуск локально

```bash
ADMIN_TOKEN=мой-пароль node server.js
```

Откройте http://localhost:3000 — магазин, http://localhost:3000/admin.html — админ-панель (войти паролем `ADMIN_TOKEN`).

## API

| Метод | Путь | Что делает |
|---|---|---|
| GET | `/api/products` | все товары (по 30, `limit`, `skip`, `select`, `sortBy`, `order`) |
| GET | `/api/products/1` | один товар |
| GET | `/api/products/search?q=мяч` | поиск |
| GET | `/api/products?limit=10&skip=10` | пагинация |
| GET | `/api/products/categories` | виды спорта |
| GET | `/api/products/category/boxing` | товары вида спорта |
| POST | `/api/products/add` | добавить товар (нужен заголовок `X-Admin-Token`) |
| PUT/PATCH | `/api/products/1` | изменить товар (админ) |
| DELETE | `/api/products/1` | удалить товар (админ) |
| GET | `/api/carts`, `/api/carts/1`, `/api/carts/user/42` | корзины |
| GET | `/api/orders` | все заказы (админ) |
| PUT | `/api/orders/:userId` | сохранить заказы покупателя |
| POST | `/api/upload` | загрузить фото товара (админ) |

## Деплой

- **Frontend на GitHub Pages**: Settings → Pages → Source: *GitHub Actions*. Workflow `.github/workflows/pages.yml` публикует сайт при каждом пуше в `main`. Без сервера сайт работает в демо-режиме (каталог только для чтения).
- **Backend + frontend на Render**: New → Blueprint → выберите этот репозиторий (`render.yaml`). Пароль админа сгенерируется в переменной `ADMIN_TOKEN`. На бесплатном плане диск временный: правки сбрасываются при перезапуске.
