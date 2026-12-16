import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Globe, ShieldAlert, Smartphone } from 'lucide-react';

const SITE = 'https://www.naijalancers.name.ng';

export default function GooglePlaySecurityNotice() {
  const title = 'Important Security Notice: NaijaLancers and Google Play';
  const description =
    'An official clarification about NaijaLancers’ Google Play Store presence and the TapStrike app listing.';

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>{title} | NaijaLancers</title>
        <meta name="description" content={description} />
        <meta name="robots" content="index,follow" />
        <link rel="canonical" href={`${SITE}/security/google-play-notice`} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={`${SITE}/security/google-play-notice`} />
        <meta property="og:type" content="article" />
      </Helmet>

      <header className="border-b border-border bg-card/50">
        <div className="mx-auto max-w-3xl px-4 py-5">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" /> Back to NaijaLancers
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 md:py-14">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-sm font-semibold text-destructive">
          <ShieldAlert className="h-4 w-4" /> Official security notice
        </div>

        <h1 className="mb-4 text-3xl font-bold leading-tight text-text-primary md:text-4xl">
          Important Notice About NaijaLancers and Google Play
        </h1>
        <p className="mb-8 text-lg text-text-secondary">
          Please read this notice carefully to avoid confusing an unrelated app listing with the official NaijaLancers service.
        </p>

        <section className="mb-8 rounded-xl border border-destructive/30 bg-destructive/5 p-5 md:p-6">
          <h2 className="mb-3 text-xl font-bold text-text-primary">Our Google Play Store status</h2>
          <p className="leading-7 text-text-primary">
            NaijaLancers does not currently control or operate an official Google Play Store app listing.
            Our access to our former Play Store publishing presence has been lost, and we are working to address the situation.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-2xl font-bold text-text-primary">Clarification about TapStrike</h2>
          <p className="leading-7 text-text-secondary">
            We have been made aware of a Google Play listing for an app called <strong className="text-text-primary">TapStrike</strong>.
            The listing shown to us displays <strong className="text-text-primary">Naijalancers Enterprise LLC</strong> as its developer.
          </p>
          <p className="leading-7 text-text-secondary">
            <strong className="text-text-primary">TapStrike is not an official NaijaLancers product.</strong>
            NaijaLancers did not develop, authorize, or endorse TapStrike. The developer name displayed on that listing
            should not be taken as proof that the app is affiliated with or approved by NaijaLancers.
          </p>
          <p className="leading-7 text-text-secondary">
            This notice is intended to prevent confusion and help users choose the genuine NaijaLancers service.
            We are not making claims here about the app’s technical behaviour; we are clarifying that it is not our product.
          </p>
        </section>

        <section className="mb-8 rounded-xl border border-border bg-card p-5 md:p-6">
          <h2 className="mb-4 text-xl font-bold text-text-primary">If you installed TapStrike believing it was NaijaLancers</h2>
          <ul className="list-disc space-y-2 pl-5 leading-7 text-text-secondary">
            <li>Uninstall TapStrike if you downloaded it because you believed it was an official NaijaLancers app.</li>
            <li>Do not enter your NaijaLancers password, verification codes, or other account credentials into it.</li>
            <li>If you already entered a password that you also use elsewhere, change that password on the relevant official services.</li>
            <li>Use only the official NaijaLancers website linked below for access to our platform.</li>
          </ul>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-2xl font-bold text-text-primary">Continue using the official NaijaLancers platform</h2>
          <a
            href={SITE}
            className="flex items-center gap-3 rounded-xl border border-border p-4 transition-colors hover:border-primary/50"
          >
            <Globe className="h-6 w-6 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-text-primary">NaijaLancers official website</span>
              <span className="block break-all text-sm text-text-secondary">www.naijalancers.name.ng</span>
            </span>
            <ExternalLink className="h-4 w-4 text-text-secondary" />
          </a>
          <a
            href={`${SITE}/install`}
            className="flex items-center gap-3 rounded-xl border border-border p-4 transition-colors hover:border-primary/50"
          >
            <Smartphone className="h-6 w-6 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-text-primary">Install the official NaijaLancers PWA</span>
              <span className="block text-sm text-text-secondary">Use the website’s install instructions to add it to your device.</span>
            </span>
            <ExternalLink className="h-4 w-4 text-text-secondary" />
          </a>
        </section>

        <section className="border-t border-border pt-6">
          <h2 className="mb-2 text-xl font-bold text-text-primary">Our commitment</h2>
          <p className="leading-7 text-text-secondary">
            The NaijaLancers web platform remains our official channel. We are working to resolve the
            Play Store publishing-account issue and will share verified updates through our official website.
            Please check the website for future announcements.
          </p>
          <p className="mt-5 font-semibold text-text-primary">NaijaLancers Management</p>
          <p className="text-sm text-text-secondary">Official public security notice</p>
        </section>
      </main>
    </div>
  );
}
