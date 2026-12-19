# FinançasPro — Projeto iOS (.IPA)

Projeto nativo iOS em **Swift + WKWebView (`WKURLSchemeHandler`)** que empacota o FinançasPro **100% offline** com exportação CSV nativa (`UIActivityViewController`) e sincronização da barra de status com o tema claro/escuro.

## Opção 1 — Gerar o `.ipa` sem ter Mac (GitHub Actions grátis)
1. Crie um repositório no GitHub e envie todos os arquivos desta pasta (incluindo `.github/workflows/build-ios-ipa.yml`).
2. Abra a aba **Actions** no GitHub → clique em **Build iOS IPA** → **Run workflow**.
3. Quando terminar (~2 minutos), baixe o artifact **`FinancasPro-iOS-IPA`** contendo o `FinancasPro.ipa`.
4. Instale o `FinancasPro.ipa` no iPhone usando **AltStore**, **SideStore** ou **Sideloadly**.

## Opção 2 — Compilar em um Mac com Xcode
```bash
brew install xcodegen
xcodegen generate
open FinancasPro.xcodeproj
```
No Xcode, selecione sua conta Apple em **Signing & Capabilities** e clique em **Run (▶)** para instalar direto no iPhone ou **Product → Archive** para exportar o `.ipa` assinado.
