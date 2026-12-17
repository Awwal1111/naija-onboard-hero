import { Link, Navigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { ArrowLeft, ArrowRight, BookOpen, Clock, Languages } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { BLOG_LANGUAGES, TRANSLATED_ARTICLES, getTranslatedArticle, type BlogLanguage } from '@/content/blogTranslations';

const SITE = 'https://www.naijalancers.name.ng';

export default function MultilingualBlog() {
  const { language, slug } = useParams<{ language?: string; slug?: string }>();

  if (!language) {
    const title = 'NaijaLancers Blog in Nigerian Languages';
    const description = 'Read practical guides about freelance work, payments and hiring in Hausa, Yoruba, Igbo and Nigerian Pidgin.';
    return (
      <div className="min-h-screen bg-background">
        <Helmet>
          <title>{title}</title>
          <meta name="description" content={description} />
          <link rel="canonical" href={`${SITE}/blog/languages`} />
          <meta property="og:title" content={title} />
          <meta property="og:description" content={description} />
          <meta property="og:url" content={`${SITE}/blog/languages`} />
        </Helmet>
        <header className="border-b border-border bg-card/50">
          <div className="container mx-auto max-w-4xl px-4 py-9">
            <Link to="/blog" className="inline-flex items-center gap-2 text-sm text-primary mb-5"><ArrowLeft className="h-4 w-4" /> English blog</Link>
            <div className="flex items-center gap-2 text-primary mb-3"><Languages className="h-5 w-5" /><span className="text-sm font-medium">NaijaLancers multilingual blog</span></div>
            <h1 className="text-3xl md:text-4xl font-bold text-text-primary mb-3">Read in your language</h1>
            <p className="text-text-secondary text-base md:text-lg max-w-2xl">Practical guides on secure payments, escrow and hiring freelancers — now available in more Nigerian languages. The original English articles remain unchanged.</p>
          </div>
        </header>
        <main className="container mx-auto max-w-4xl px-4 py-8 space-y-10">
          <section>
            <h2 className="text-xl font-bold text-text-primary mb-4">Choose a language</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {BLOG_LANGUAGES.map((item) => (
                <a key={item.code} href={`#language-${item.code}`} className="rounded-xl border border-border p-4 hover:border-primary/50 transition-colors">
                  <span className="block font-semibold text-text-primary">{item.nativeName}</span>
                  <span className="text-sm text-text-secondary">{item.name}</span>
                </a>
              ))}
            </div>
          </section>
          {BLOG_LANGUAGES.map((item) => (
            <section id={`language-${item.code}`} key={item.code}>
              <div className="flex items-baseline justify-between gap-3 mb-4">
                <h2 className="text-xl font-bold text-text-primary">{item.nativeName}</h2>
                <span className="text-sm text-text-secondary">{TRANSLATED_ARTICLES[item.code].length} articles</span>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {TRANSLATED_ARTICLES[item.code].map((article) => (
                  <Link key={article.slug} to={`/blog/languages/${item.code}/${article.slug}`} className="group">
                    <Card className="h-full transition-all hover:shadow-lg hover:border-primary/40">
                      <CardContent className="p-5 space-y-3">
                        <Badge variant="secondary">{article.category}</Badge>
                        <h3 className="font-semibold text-text-primary group-hover:text-primary">{article.title}</h3>
                        <p className="text-sm text-text-secondary line-clamp-3">{article.description}</p>
                        <span className="inline-flex items-center gap-1 text-sm text-primary font-medium"><Clock className="h-3.5 w-3.5" /> {article.readTime} <ArrowRight className="h-3.5 w-3.5 ml-1" /></span>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </main>
      </div>
    );
  }

  const languageInfo = BLOG_LANGUAGES.find((item) => item.code === language);
  const article = slug ? getTranslatedArticle(language, slug) : undefined;
  if (!languageInfo || !article) return <Navigate to="/blog/languages" replace />;

  const canonical = `${SITE}/blog/languages/${language}/${article.slug}`;
  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: article.title,
    description: article.description,
    inLanguage: language === 'ha' ? 'ha' : language === 'yo' ? 'yo' : language === 'ig' ? 'ig' : 'pcm',
    author: { '@type': 'Organization', name: 'NaijaLancers Team' },
    publisher: { '@type': 'Organization', name: 'NaijaLancers', url: SITE },
    mainEntityOfPage: canonical,
    url: canonical,
    isBasedOn: `${SITE}/blog/${article.sourceSlug}`,
  };

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>{article.title} | NaijaLancers</title>
        <meta name="description" content={article.description} />
        <meta name="keywords" content={`NaijaLancers, ${languageInfo.name}, freelance Nigeria, ${article.category}`} />
        <link rel="canonical" href={canonical} />
        <link rel="alternate" hrefLang="en" href={`${SITE}/blog/${article.sourceSlug}`} />
        <link rel="alternate" hrefLang={languageInfo.code} href={canonical} />
        <meta property="og:title" content={article.title} />
        <meta property="og:description" content={article.description} />
        <meta property="og:url" content={canonical} />
        <meta property="og:type" content="article" />
        <script type="application/ld+json">{JSON.stringify(articleLd)}</script>
      </Helmet>
      <header className="border-b border-border bg-card/40">
        <div className="container mx-auto max-w-3xl px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <Link to="/blog/languages" className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-primary"><ArrowLeft className="h-4 w-4" /> All language articles</Link>
          <Badge variant="secondary">{languageInfo.nativeName}</Badge>
        </div>
      </header>
      <article className="container mx-auto max-w-3xl px-4 py-8">
        <div className="flex items-center gap-2 text-primary mb-3"><BookOpen className="h-4 w-4" /><span className="text-sm font-medium">NaijaLancers multilingual blog</span></div>
        <Badge variant="secondary" className="mb-3">{article.category}</Badge>
        <h1 className="text-3xl md:text-4xl font-bold text-text-primary mb-4 leading-tight">{article.title}</h1>
        <p className="text-text-secondary text-lg leading-relaxed mb-5">{article.description}</p>
        <div className="flex items-center gap-3 text-sm text-text-secondary border-b border-border pb-6 mb-8"><Clock className="h-4 w-4" /> {article.readTime}<span>NaijaLancers Team</span></div>
        <div className="prose prose-lg max-w-none">
          {article.sections.map((section, index) => (
            <section key={section.heading} className="mt-8">
              <h2 className="text-2xl font-bold text-text-primary mb-3">{section.heading}</h2>
              <div className="text-text-secondary leading-relaxed space-y-4">
                {section.paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}
                {section.bullets && <ul className="list-disc pl-6 space-y-2">{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
              </div>
            </section>
          ))}
        </div>
        <div className="mt-12 border-t border-border pt-6 space-y-3">
          <p className="text-sm text-text-secondary">Read the original English article:</p>
          <Link to={`/blog/${article.sourceSlug}`} className="inline-flex items-center gap-2 text-primary underline">{article.sourceSlug.replaceAll('-', ' ')} <ArrowRight className="h-4 w-4" /></Link>
          <p className="text-xs text-text-secondary">This is a localized language edition of the English guide. Platform features, fees and payment availability can change; always check the current information shown in your NaijaLancers account.</p>
          <Link to="/blog/languages" className="inline-flex items-center gap-2 text-sm text-primary"><ArrowLeft className="h-4 w-4" /> Browse other languages</Link>
        </div>
      </article>
    </div>
  );
}
