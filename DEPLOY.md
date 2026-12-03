# GitHub и сервер Ubuntu

## 1. GitHub

Распакуйте архив на компьютере. Откройте терминал в папке `paradoxengine-gift`:

```bash
git init
git add .
git commit -m "Initial ParadoxEngine Gift source"
```

Создайте пустой репозиторий GitHub без автоматически добавленного README.
Скопируйте из GitHub команды для отправки существующего репозитория
(`git remote add origin ...` и `git push ...`) и выполните их в этой папке.
Адрес репозитория и ваши данные доступа в архиве не зашиты.

Не добавляйте в GitHub ADMIN_KEY, файлы `.env`, данные сервера или резервные копии.
Файл `.gitignore` уже исключает `.env`, зависимости и `server/data`.

## 2. Разместить витрину на Ubuntu

Каталоговый сервер у вас уже работает как `paradox-gift.service` на 8787.
Не заменяйте его и не удаляйте `/root/paradox-gift-server/data`.
Не трогайте приложения tarot и crypto, их службы и конфигурации Nginx.

Загрузите ZIP на сервер через SFTP/SCP, например в `/root/`.
Распакуйте его в отдельную новую папку `/opt/paradoxengine-gift`.
В архиве уже есть верхняя папка `paradoxengine-gift`, поэтому распаковка
в `/opt` даст нужный путь. Не распаковывайте поверх существующего приложения.

Проверьте, свободен ли новый порт:

```bash
ss -ltnp | grep ':8790 ' || true
```

Если порт занят, выберите другой свободный и измените его во всех примерах ниже.

Если Bun отсутствует, установите его по официальной инструкции https://bun.sh/docs/installation.
Затем в отдельной новой папке проекта выполните:

```bash
cd /opt/paradoxengine-gift
bun install --frozen-lockfile
bun run test --maxWorkers=2
bun run build
```

Сборка требует свободной памяти. На небольшом VPS лучше собрать на компьютере/Linux
с теми же версиями Node/Bun и перенести весь `.output` на сервер.
Бинарных зависимостей для запуска production-сборки не требуется;
не запускайте сборку на VPS одновременно с другими тяжёлыми задачами.

## 3. Отдельная служба витрины

Пример — `deploy/paradox-gift-web.service`. Перед установкой проверьте путь Node:

```bash
command -v node
```

В примере используется `/usr/bin/node`; поправьте ExecStart, если путь другой.
Файлы приложения должны быть доступны для чтения пользователю `www-data`.
Для новой папки, в которой нет секретов:

```bash
chmod -R a+rX /opt/paradoxengine-gift
cp /opt/paradoxengine-gift/deploy/paradox-gift-web.service /etc/systemd/system/paradox-gift-web.service
systemctl daemon-reload
systemctl enable --now paradox-gift-web
systemctl status paradox-gift-web --no-pager
curl -f http://127.0.0.1:8790/api/public/tonconnect-manifest
```

Служба `paradox-gift-web` — витрина, `paradox-gift` — уже работающий каталог.
Это две разные программы на разных портах.

## 4. Nginx и уже выпущенный HTTPS

Сначала сохраните копию только конфига gift:

```bash
cp /etc/nginx/sites-available/gift /etc/nginx/sites-available/gift.backup
```

В существующем HTTPS-блоке `server_name gift.globalitica.online` замените старый
`location /` на три блока из `deploy/nginx-locations.conf`.
Сохраните строки сертификата Certbot, `listen 443 ssl`, остальные SSL-настройки
и HTTP-перенаправление. Не добавляйте второй блок с таким же доменом.

```bash
nginx -t && systemctl reload nginx
curl -f https://gift.globalitica.online/api/health
curl -f https://gift.globalitica.online/api/collections
curl -f https://gift.globalitica.online/api/public/tonconnect-manifest
```

Откройте `https://gift.globalitica.online/`: теперь на главном адресе должна быть
витрина, `/admin` — управление коллекциями. До этого здесь был только API каталога.
Проверьте добавление своей коллекции, её появление на главной и после перезагрузки.
Ключ администратора вводите только в форме, никогда не отправляйте его в чат.
Не создавайте новый ключ вместо действующего без необходимости.

## 5. Резервные копии

Сохраняйте `/root/paradox-gift-server/data/collections.json` и существующие
настройки службы каталога в защищённом месте вне публичного репозитория.
Обновление витрины не должно затрагивать эти данные.
При ошибке запуска смотрите:

```bash
journalctl -u paradox-gift-web -n 50 --no-pager
```

Не публикуйте вывод журналов, если он содержит приватные данные.

## Проверки перед реальными продажами

Этот архив не включает реальные платежи, минт и бот-доставку.
Не принимайте деньги через демонстрационные кнопки.
Перед продажами нужна отдельная реализация проверки Telegram-пользователя,
оплат, подтверждения транзакций и постоянного хранения покупок на вашем сервере.
