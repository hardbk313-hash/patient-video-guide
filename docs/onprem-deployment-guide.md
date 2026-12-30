# 患者さん向け説明ポータル 院内導入手順書

情報システム課・医療情報システム担当者向けです。院内サーバーに Docker で設置し、病棟や外来の iPad / PC から説明動画と PDF を配信するための構成と手順をまとめています。

患者さんの画面にログインはありません。資料の登録、変更、削除は「資料の登録（職員用）」から行い、その画面だけがパスワードで保護されます。

## 1. システム構成

院内の端末は、原則としてリバースプロキシだけを経由してアプリへ接続します。PostgreSQL とアップロードファイルはサーバー内に残し、院内 LAN へは公開しません。

```text
院内 iPad / PC
        |
        | 院内 LAN（HTTPS を推奨）
        v
リバースプロキシ（Caddy または nginx）
        |
        | 127.0.0.1:8080
        v
patient-guide コンテナ
        |                         |
        | SQL                     | 動画・PDF
        v                         v
PostgreSQL コンテナ          uploads ボリューム
（postgres-data）            （/data/uploads）

YouTube / Google ドライブ / Vimeo を登録した場合だけ、
視聴中の端末のブラウザが院内 LAN から外部サイトへ直接接続します。
アプリのサーバー自身は、それらの動画を取得しません。
```

```mermaid
flowchart LR
  client[院内 iPad / PC]
  proxy[リバースプロキシ<br/>HTTPS]
  app[patient-guide<br/>コンテナ]
  db[(PostgreSQL<br/>postgres-data)]
  files[(アップロード<br/>uploads)]
  external[YouTube など<br/>外部サイト]

  client -->|院内 LAN| proxy --> app
  app --> db
  app --> files
  client -.->|外部動画を開いたときだけ| external
```

アップロードした MP4、WebM、MOV、PDF だけで運用する場合、アプリとデータベースは外部インターネットへ出る必要はありません。

## 2. 推奨サーバースペックと前提条件

| 項目 | 推奨 |
| --- | --- |
| OS | Ubuntu Server 22.04 LTS / 24.04 LTS、または Docker Engine を導入できる RHEL 9 系 |
| CPU | 2 vCPU 以上 |
| メモリ | 4 GB 以上。同時に多数の端末へ動画を配信する場合は 8 GB |
| ディスク | OS とデータベースで 30 GB。加えて説明動画の総容量。目安として 100 本・1 本 500 MB なら約 50 GB を追加し、空きは総容量の 30% 以上を残す |
| Docker Engine | 24 以上 |
| Docker Compose | v2（`docker compose` コマンド） |
| 公開するポート | 端末から見る HTTPS は TCP 443。アプリ本体の待受は既定で TCP 8080 |
| 公開しないポート | PostgreSQL 5432。compose ファイルはデータベースのポートを院内 LAN へ出していません |

アプリが受け取れる 1 ファイルの上限は、動画 80 MB、PDF 20 MB です。それより大きい手術動画を登録する場合は、事前に 80 MB 以下へ圧縮してください。

設置ディレクトリの例は `/opt/patient-guide` です。以降のコマンドは、そのディレクトリで実行する前提です。

## 3. セキュリティとネットワーク

### 閉域 LAN

アップロードした動画と PDF だけを使う場合、サーバーから外部への通信は不要です。必要な通信は次のとおりです。

- 病棟・外来の端末から、リバースプロキシの TCP 443
- 同じサーバーの中で、アプリコンテナから PostgreSQL コンテナ
- 管理用端末から、設置作業のための SSH など、既存の運用で許可している管理通信

PostgreSQL のポートは compose ファイルで公開していません。データベースのパスワードと職員用の初期パスワードは `.env` にだけ書き、ファイルの権限は設置担当者だけが読めるようにします。

```bash
chmod 600 .env
```

### 外部動画

YouTube、Google ドライブ、Vimeo の URL を登録した場合、再生時に視聴端末のブラウザがそのサイトへ直接接続します。アプリのサーバーが動画を代理取得する仕組みではありません。

院内プロキシやフィルタでそれらのサイトが遮断されている端末では、外部動画は再生できません。その説明は、MP4 などを職員画面からアップロードして配信してください。アップロードしたファイルは、オフライン保存の対象にもなります。

### HTTPS とオフライン

iPad のホーム画面への追加、Service Worker、端末内への一括ダウンロードは、ブラウザが安全な接続と判定したときだけ有効です。院内の IP アドレスを HTTP で開く運用では、画面の閲覧はできますが、オフライン保存は期待できません。

オフライン運用が必要な場合は、院内認証局が発行した証明書をリバースプロキシに設定し、iPad にその認証局を信頼させてください。証明書の名前は、端末が実際に開くホスト名と一致させてください。

HTTP のまま使う場合は、オンラインで見る用途に限定してください。

### 職員画面

「資料の登録（職員用）」は、画面を開くたびにパスワードを要求します。ログイン状態はブラウザのメモリだけにあり、再読み込み、別タブ、患者画面へ戻る操作、ログアウトで消えます。

最初のパスワードは `.env` の `STAFF_ADMIN_PASSWORD` です。職員画面の「職員用パスワードの変更」から変更すると、ソルト付きのハッシュが PostgreSQL に保存され、以後はそのハッシュが使われます。変更後に `.env` の値を書き換えても、変更済みのパスワードは戻りません。忘れた場合は、データベースの `staff_password` を削除してからアプリを再起動すると、再び `.env` の初期パスワードで入れます。

```bash
docker compose exec db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "delete from staff_password where id = 1;"
docker compose restart app
```

`POSTGRES_USER` と `POSTGRES_DB` は `.env` の値に読み替えてください。

## 4. 導入手順

1. Docker Engine と Docker Compose v2 を設置サーバーへ導入します。
2. このリポジトリを `/opt/patient-guide` など、管理用のディレクトリへ配置します。
3. 設定ファイルを作成します。

```bash
cd /opt/patient-guide
cp .env.example .env
chmod 600 .env
```

4. `.env` の `POSTGRES_PASSWORD` と `STAFF_ADMIN_PASSWORD` を、院内で管理するパスワードに変更します。`DATABASE_URL` のパスワードも、`POSTGRES_PASSWORD` と同じ値にします。ユーザー名またはデータベース名を変えた場合は、`DATABASE_URL` の対応する部分も同じ値にします。
5. コンテナを起動します。初回はアプリのイメージ作成が含まれるため、完了まで待ちます。

```bash
docker compose up -d
```

6. 状態を確認します。`db` と `app` が `healthy` になれば待受は完了です。

```bash
docker compose ps
curl -fsS http://127.0.0.1:8080/api/health
```

`APP_PORT` を変えている場合は、8080 をそのポートに読み替えてください。応答は `{"ok":true}` です。

7. 管理用 PC のブラウザで `http://設置サーバー:8080/staff` を開き、`.env` の初期パスワードでログインします。ログイン後、すぐに「職員用パスワードの変更」から運用パスワードへ変更します。
8. 患者画面 `http://設置サーバー:8080/` を開き、初期データ「整形外科 / 大腿骨近位部骨折の治療」と、ほかのカテゴリのサンプルが表示されることを確認します。サンプルは職員画面から差し替えまたは削除できます。
9. オフライン保存を使う場合は、先にリバースプロキシで HTTPS を有効にします。設定例は `Caddyfile.example` と、この文書の末尾にある nginx の例です。
10. iPad の Safari で、院内ホスト名の HTTPS アドレスを開きます。「共有」から「ホーム画面に追加」を選びます。
11. 職員画面の「この端末にオフライン保存（一括ダウンロード）」を実行します。電波の届かない場所では、保存済みの動画と PDF だけが再生できます。外部 URL の動画は、その場所では再生できません。

## 5. バックアップとリストア

データは 2 か所に分かれています。

- PostgreSQL ボリューム `postgres-data`: 診療科、資料、質問、視聴回数、職員パスワードのハッシュ、ファイルの管理情報
- `uploads` ボリューム: アップロードした動画と PDF の本体

片方だけでは復元できません。同じ時刻の組で保管してください。

### バックアップ

```bash
cd /opt/patient-guide
mkdir -p /var/backups/patient-guide
stamp=$(date +%Y%m%d-%H%M%S)

docker compose exec -T db \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom \
  > "/var/backups/patient-guide/db-${stamp}.dump"

docker run --rm \
  -v patient-guide_uploads:/data:ro \
  -v /var/backups/patient-guide:/backup \
  alpine:3.20 \
  tar -C /data -czf "/backup/uploads-${stamp}.tar.gz" .
```

`POSTGRES_USER` と `POSTGRES_DB` は `.env` の値です。ボリューム名は `docker volume ls` で確認できます。compose のプロジェクト名が `patient-guide` のとき、アップロード用ボリュームは `patient-guide_uploads` です。

### リストア

復元先は、空のボリュームを持つ停止中の環境で行ってください。稼働中のデータへ上書きする場合は、先に現行のバックアップを取ってください。

```bash
cd /opt/patient-guide
docker compose down

docker volume rm patient-guide_postgres-data patient-guide_uploads
docker volume create patient-guide_postgres-data
docker volume create patient-guide_uploads

docker run --rm \
  -v patient-guide_uploads:/data \
  -v /var/backups/patient-guide:/backup \
  alpine:3.20 \
  tar -C /data -xzf /backup/uploads-YYYYMMDD-HHMMSS.tar.gz

docker compose up -d db
docker compose exec -T db \
  pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists \
  < /var/backups/patient-guide/db-YYYYMMDD-HHMMSS.dump

docker compose up -d
```

`pg_restore` の `--clean` は、復元先にある同名のテーブルを作り直します。本番データを消す操作になるため、ファイル名と復元先を確認してから実行してください。

## 6. アップデート

```bash
cd /opt/patient-guide
# 新しい版のファイルをこのディレクトリへ配置する
docker compose build
docker compose up -d
docker compose ps
curl -fsS http://127.0.0.1:8080/api/health
```

データベースの変更は、アプリの起動時に未適用分だけ実行されます。適用済みのデータを消す処理は入っていません。アップデートの前に、前節のバックアップを取ってください。

## 7. リバースプロキシの例

Caddy の例はリポジトリ直下の `Caddyfile.example` です。nginx で受ける場合の例は次のとおりです。証明書のパスとホスト名は院内の値に置き換えてください。

```nginx
server {
    listen 443 ssl;
    server_name patient-guide.example.local;

    ssl_certificate     /etc/nginx/certs/hospital.crt;
    ssl_certificate_key /etc/nginx/certs/hospital.key;

    client_max_body_size 80m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

`client_max_body_size` は、職員画面からアップロードする動画の上限に合わせています。

## 8. 確認コマンド

```bash
docker compose ps
docker compose logs --tail=100 app
docker compose logs --tail=100 db
curl -fsS http://127.0.0.1:8080/api/health
```

`app` が再起動を繰り返す場合は、`.env` の `DATABASE_URL` と PostgreSQL のユーザー、パスワード、データベース名が一致しているかを確認してください。
