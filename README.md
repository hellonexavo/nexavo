This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Website Audit

The service at `/website-audit` defaults to an interactive sample. Sandbox and live checkout are configured separately.

- Sandbox uses `YY_AUDIT_MODE=sandbox`, the existing `PAYPAL_ENV=sandbox` and sandbox PayPal credentials, plus `YY_AUDIT_SESSION_KEY`.
- Live uses `YY_AUDIT_MODE=live`, `YY_AUDIT_PAYPAL_CLIENT_ID`, `YY_AUDIT_PAYPAL_CLIENT_SECRET`, `YY_AUDIT_PAYPAL_MERCHANT_ID` and `YY_AUDIT_SESSION_KEY`. Set live mode when YY Builds can accept paid work and has verified its merchant account, checkout terms and tax treatment.
- Store a base64-encoded random 32-byte session key in the host's environment secrets. Use a different key per environment and keep it stable so existing reports can reopen. Reports stay in the buyer's browser for seven days after capture and can be saved as a PDF.
- Set `YY_AUDIT_PAGESPEED_KEY` to include Google mobile Lighthouse data when a run completes. The base report measures the page's initial response and HTML size, and checks its mobile viewport markup.

To verify a sandbox checkout, use a public HTTPS site you control, add the TXT record shown on the page, and complete the test purchase with a sandbox buyer. Check that the free scan shows counts, the purchase amount is €29 EUR, and the full report and PDF controls appear after a completed capture. Test cancellation and returning in the same browser.
