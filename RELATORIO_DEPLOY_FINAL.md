# Relatório de Deploy e Diagnóstico de Erro

## 1. Status do Deploy
- **Versão:** v1.1.5
- **URL:** https://portal.prezenzaa.com.br
- **ID do Deploy:** `prezenzaa-6i6ifoslw-leoaalvs-gmailcoms-projects.vercel.app`

## 2. Diagnóstico do Erro "API key not valid"
O erro "API key not valid" ocorre quando a aplicação tenta inicializar o Firebase com uma chave incorreta ou de placeholder.

### Causa Provável
O deploy anterior pode ter "queimado" as variáveis do arquivo `.env.local` local (que continha placeholders como "your-api-key") no pacote final.

### Ação Realizada
Realizei um novo deploy removendo temporariamente o arquivo `.env.local` local. Isso força o processo de build da Vercel a utilizar as **Environment Variables** configuradas no painel da Vercel.

## 3. Próximos Passos (Se o erro persistir)
Se o login continuar falhando, significa que as variáveis no painel da Vercel estão incorretas ou ausentes.

Por favor, acesse o painel da Vercel:
1. Vá em **Settings** > **Environment Variables**.
2. Verifique se as seguintes chaves estão cadastradas (exatamente com estes nomes):
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
   - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
3. Se estiverem lá, verifique se o valor da `API_KEY` não tem aspas extras ou espaços.
4. Se alterar algo, vá em **Deployments** e clique em **Redeploy** no último deploy.
