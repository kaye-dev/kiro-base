# CloudFront デフォルトドメインブロック機能

## 概要

代替ドメインが設定されている場合、CloudFrontデフォルトドメイン（`*.cloudfront.net`）へのアクセスを CloudFront Functions を利用して 403 でブロックします。

## 機能

- 代替ドメイン設定時に自動適用
- 開発時は代替ドメイン未設定でデフォルトドメイン使用可能

## 動作確認

```bash
# デフォルトドメイン（403が返る）
curl -i https://YOUR_DISTRIBUTION_ID.cloudfront.net

# 代替ドメイン（正常アクセス）
curl -i https://your-custom-domain.com
```

## コスト比較

| 月間リクエスト | CloudFront Functions | AWS WAF |
| :------------: | -------------------: | ------: |
|     100万      |                $0.10 |   $6.60 |
|    1,000万     |                $1.00 |  $12.00 |
|      1億       |               $10.00 |  $71.00 |

CloudFront FunctionsはAWS WAF より 6〜12 倍安価
