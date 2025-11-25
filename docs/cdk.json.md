# cdk.json の設定内容

## AWS WAF による制限を有効化する

### IP アドレスによる制限

Web アプリへのアクセスを IP アドレスで制限したい場合、AWS WAF による IP アドレス制限を有効化することができます。 allowedIpV4AddressRanges では許可する IPv4 の CIDR を配列で指定することができ、allowedIpV6AddressRanges では許可する IPv6 の CIDR を配列で指定することができます。

```json
{
  // AWS WAF > IP アドレスによる制限
  "allowedIpV4AddressRanges": ["192.168.0.0/24"], // null から、許可 CIDR リストを指定することで有効化
  "allowedIpV6AddressRanges": ["2001:0db8::/32"] // null から、許可 CIDR リストを指定することで有効化
}
```

### 地理的制限

Web アプリへのアクセスをアクセス元の国で制限したい場合、AWS WAF による地理的制限を有効化することができます。 allowedCountryCodes で許可する国を Country Code の配列で指定することができます。 指定する国の [Country Code はISO 3166-2 from wikipedia](https://en.wikipedia.org/wiki/ISO_3166-2) をご参照ください。

```json
{
  // AWS WAF > 地理的制限
  "allowedCountryCodes": ["JP"] // null から、許可国リストを指定することで有効化
}
```

#### 備考

`allowedIpV4AddressRanges` と `allowedIpV6AddressRanges` と `allowedCountryCodes` は AND ではなく **OR** 条件になる

## カスタムドメインの使用

カスタムドメインを使用する場合、以下の 3 つのパラメータを設定します：

- `hostName`: サブドメイン部分（`null` の場合はルートドメインを使用）
- `domainName`: ベースドメイン名
- `hostedZoneId`: Route53 ホストゾーン ID（必須）

### パターン1: サブドメイン付き

Route53 でドメインを管理している場合、すべて自動化されます。

**設定例（`app.example.com` を使用）:**

```json
{
  "context": {
    "hostName": "app",
    "domainName": "example.com",
    "hostedZoneId": "Z1234567890ABC"
  }
}
```

**デプロイ:** `npm run cdk:deploy` → 5〜10分で完了

---

### パターン2: ルートドメイン

**設定例（`example.com` を直接使用）:**

```json
{
  "context": {
    "hostName": null,
    "domainName": "example.com",
    "hostedZoneId": "Z1234567890ABC"
  }
}
```

**デプロイ:** `npm run cdk:deploy` → 5〜10分で完了

**注意:**

- Route53 ホストゾーン ID が必須です
- ACM 証明書は `us-east-1` リージョンで作成されます
- 証明書の DNS 検証は Route53 により自動的に行われます
