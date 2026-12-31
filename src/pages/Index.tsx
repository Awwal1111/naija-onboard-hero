import { Link, Navigate } from 'react-router-dom'
import { EnhancedSearchBar } from '@/components/EnhancedSearchBar'
import { Logo } from '@/components/ui/logo'
import { BrandButton } from '@/components/ui/brand-button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Facebook, Youtube, Linkedin, MessageSquare, Phone, Users, Shield, ArrowRight, Briefcase, DollarSign, Clock, Award, Wallet, UserCheck, CheckCircle2, Building2, Code2, BookOpen, MapPin, ShoppingBag, Download, GraduationCap } from 'lucide-react'
import heroImage from '@/assets/hero-image.jpg'

import { SocialProofSection } from '@/components/SocialProofSection'
import { FeaturedContestsSection } from '@/components/FeaturedContestsSection'
import { FeaturedGigsSection } from '@/components/FeaturedGigsSection'
import { WhatsAppShareCTA } from '@/components/WhatsAppShareCTA'
import { BLOG_POSTS } from '@/content/blogPosts'

import { detectMiniPaySync } from '@/lib/minipay'
import { useAuthContext as useAuth } from '@/contexts/AuthContext'

// SYNC detection at module load - NO context hooks
const isMiniPayEnv = detectMiniPaySync().isMiniPay

// An installed PWA should never see the marketing page
const isInstalledApp = (() => {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as any).standalone === true
})()

const Index = () => {
  const { user, loading } = useAuth()
  // MiniPay users go directly to feed - NO login screens
  if (isMiniPayEnv) {
    return <Navigate to="/feed" replace />
  }
  if (user) {
    return <Navigate to="/feed" replace />
  }
  if (isInstalledApp) {
    if (loading) return null
    return <Navigate to="/login" replace />
  }

  const handleSocialLink = (url: string) => {
    window.open(url, '_blank')
  }

  const handleWhatsApp = () => {
    const phoneNumber = "08167140857"
    const whatsappUrl = `https://wa.me/234${phoneNumber.slice(1)}`
    window.open(whatsappUrl, '_blank')
  }

  return (
    <div className="min-h-screen bg-background pb-16 md:pb-0">
      {/* Clean responsive navigation */}
      <nav className="sticky top-0 z-50 border-b border-border/70 bg-background/95 backdrop-blur">
        <div className="container mx-auto flex min-h-16 items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <div className="hidden items-center gap-6 lg:flex">
            <Link to="/p/gigs" className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary">Browse Gigs</Link>
            <Link to="/p/experts" className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary">Find Experts</Link>
            <Link to="/p/jobs" className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary">View Jobs</Link>
            <Link to="/marketplace" className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary">Marketplace</Link>
            <Link to="/digital-products" className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary">Digital Products</Link>
            <Link to="/courses" className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary">Courses</Link>
            <Link to="/blog" className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary">Blog</Link>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <BrandButton variant="ghost" asChild size="sm"><Link to="/login">Log In</Link></BrandButton>
            <BrandButton asChild size="sm"><Link to="/signup">Get Started</Link></BrandButton>
          </div>
        </div>
        <div className="border-t border-border/50 px-3 py-2 lg:hidden">
          <div className="container mx-auto flex gap-2 overflow-x-auto whitespace-nowrap pb-1">
            <Link to="/p/gigs" className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium">Browse Gigs</Link>
            <Link to="/p/experts" className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium">Find Experts</Link>
            <Link to="/p/jobs" className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium">View Jobs</Link>
            <Link to="/marketplace" className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium">Marketplace</Link>
            <Link to="/digital-products" className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium">Digital Products</Link>
            <Link to="/courses" className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium">Courses</Link>
            <Link to="/blog" className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium">Blog</Link>
          </div>
        </div>
      </nav>

      {/* Public security notice: visible to visitors before they browse the marketplace */}
      <section aria-label="Important Google Play security notice" className="border-b border-amber-500/30 bg-amber-500/10">
        <div className="container mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <p className="text-sm text-foreground">
            <span className="font-semibold">Important security notice:</span>{' '}
            TapStrike is not an official NaijaLancers product. Please read our clarification.
          </p>
          <Link to="/security/google-play-notice" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline shrink-0">
            Read the notice <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Clear two-sided marketplace hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary/[0.07] via-background to-background py-12 sm:py-16 lg:py-20">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
        <div className="container relative mx-auto px-4 sm:px-6">
          <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14">
            <div className="space-y-6">
              <Badge variant="secondary" className="border-primary/20 bg-primary/10 px-3 py-1 text-primary">
                <Users className="mr-2 h-4 w-4" /> A marketplace for talent and opportunity
              </Badge>
              <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                Find opportunities.
                <span className="mt-1 block">Showcase your skills.</span>
                <span className="mt-1 block text-primary">Hire great talent.</span>
              </h1>
              <p className="max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
                NaijaLancers connects freelancers with work opportunities and helps clients discover skilled professionals. Create your profile, explore services or find the right person for your next project.
              </p>
              <div className="flex flex-col gap-3 pt-1 sm:flex-row">
                <BrandButton asChild size="lg" className="w-full sm:w-auto">
                  <Link to="/p/jobs"><Briefcase className="mr-2 h-5 w-5" /> Explore Opportunities <ArrowRight className="ml-2 h-4 w-4" /></Link>
                </BrandButton>
                <BrandButton variant="outline" asChild size="lg" className="w-full sm:w-auto">
                  <Link to="/p/experts"><Users className="mr-2 h-5 w-5" /> Find Talent</Link>
                </BrandButton>
                <BrandButton variant="outline" asChild size="lg" className="w-full sm:w-auto border-primary/40 text-primary">
                  <Link to="/request-a-service"><MessageSquare className="mr-2 h-5 w-5" /> Tell Us What You Need</Link>
                </BrandButton>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary" /> Find work</span>
                <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary" /> Promote your services</span>
                <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary" /> Hire professionals</span>
              </div>
            </div>
            <div className="relative mx-auto w-full max-w-xl">
              <div className="absolute -inset-4 rounded-[2rem] bg-primary/10 blur-2xl" />
              <div className="relative overflow-hidden rounded-3xl border border-border/70 bg-card shadow-xl">
                <img src={heroImage} alt="Freelancers and clients connecting through NaijaLancers" className="aspect-[5/4] w-full object-cover" loading="eager" />
                <div className="flex items-center justify-between gap-4 border-t border-border bg-card px-4 py-3 sm:px-5">
                  <div>
                    <p className="font-semibold text-foreground">Your skills. Your next opportunity.</p>
                    <p className="text-sm text-muted-foreground">Start with a free account.</p>
                  </div>
                  <Link to="/signup" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline">Join now <ArrowRight className="h-4 w-4" /></Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Product discovery: the four NaijaLancers products */}
      <section aria-labelledby="products-heading" className="border-b border-border bg-background py-12 sm:py-14">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="mx-auto max-w-6xl">
            <div className="mb-7">
              <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-primary">Explore NaijaLancers</p>
              <h2 id="products-heading" className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">More ways to find opportunities</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Explore jobs, shop from the marketplace, discover digital products and build new skills with courses.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="h-full border-border/70 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
                <CardHeader>
                  <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10"><MapPin className="h-5 w-5 text-primary" /></div>
                  <CardTitle className="text-lg">Local Jobs</CardTitle>
                  <CardDescription>Find local and online job opportunities.</CardDescription>
                </CardHeader>
                <CardContent><Link to="/daily-jobs" className="inline-flex items-center text-sm font-semibold text-primary hover:underline">Explore jobs <ArrowRight className="ml-1 h-4 w-4" /></Link></CardContent>
              </Card>
              <Card className="h-full border-border/70 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
                <CardHeader>
                  <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10"><ShoppingBag className="h-5 w-5 text-primary" /></div>
                  <CardTitle className="text-lg">Marketplace</CardTitle>
                  <CardDescription>Browse physical products listed by sellers on NaijaLancers.</CardDescription>
                </CardHeader>
                <CardContent><Link to="/marketplace" className="inline-flex items-center text-sm font-semibold text-primary hover:underline">Browse marketplace <ArrowRight className="ml-1 h-4 w-4" /></Link><p className="mt-2 text-xs text-muted-foreground">Checkout is being prepared.</p></CardContent>
              </Card>
              <Card className="h-full border-border/70 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
                <CardHeader>
                  <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10"><Download className="h-5 w-5 text-primary" /></div>
                  <CardTitle className="text-lg">Digital Products</CardTitle>
                  <CardDescription>Discover useful digital products and resources.</CardDescription>
                </CardHeader>
                <CardContent><Link to="/digital-products" className="inline-flex items-center text-sm font-semibold text-primary hover:underline">Explore products <ArrowRight className="ml-1 h-4 w-4" /></Link></CardContent>
              </Card>
              <Card className="h-full border-border/70 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
                <CardHeader>
                  <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10"><GraduationCap className="h-5 w-5 text-primary" /></div>
                  <CardTitle className="text-lg">Courses</CardTitle>
                  <CardDescription>Learn new skills and grow your knowledge.</CardDescription>
                </CardHeader>
                <CardContent><Link to="/courses" className="inline-flex items-center text-sm font-semibold text-primary hover:underline">Explore courses <ArrowRight className="ml-1 h-4 w-4" /></Link></CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Social Proof Testimonials - right after hero for trust */}
      <SocialProofSection />

      {/* Featured Gigs Section */}
      <FeaturedGigsSection />

      {/* Featured Contests Section */}
      <FeaturedContestsSection />

      {/* Practical platform benefits */}
      <section className="bg-muted/30 py-14 sm:py-16">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="mx-auto max-w-6xl">
            <div className="mb-9 max-w-2xl">
              <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-primary">One platform, two sides</p>
              <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Everything you need to move forward</h2>
              <p className="mt-3 text-muted-foreground">Whether you are looking for work or hiring for a project, NaijaLancers gives you practical tools to get started.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Card className="border-border/70 shadow-sm transition-shadow hover:shadow-md">
                <CardHeader><div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10"><Briefcase className="h-5 w-5 text-primary" /></div><CardTitle className="text-lg">Explore job opportunities</CardTitle></CardHeader>
                <CardContent><p className="text-sm leading-6 text-muted-foreground">Browse available jobs and submit applications that match your skills and experience.</p><Link to="/p/jobs" className="mt-4 inline-flex items-center text-sm font-semibold text-primary hover:underline">Find jobs <ArrowRight className="ml-1 h-4 w-4" /></Link></CardContent>
              </Card>
              <Card className="border-border/70 shadow-sm transition-shadow hover:shadow-md">
                <CardHeader><div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10"><Users className="h-5 w-5 text-primary" /></div><CardTitle className="text-lg">Discover skilled freelancers</CardTitle></CardHeader>
                <CardContent><p className="text-sm leading-6 text-muted-foreground">Explore professional profiles and services to find people suited to your project.</p><Link to="/p/experts" className="mt-4 inline-flex items-center text-sm font-semibold text-primary hover:underline">Find experts <ArrowRight className="ml-1 h-4 w-4" /></Link></CardContent>
              </Card>
              <Card className="border-border/70 shadow-sm transition-shadow hover:shadow-md">
                <CardHeader><div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10"><DollarSign className="h-5 w-5 text-primary" /></div><CardTitle className="text-lg">Offer your services</CardTitle></CardHeader>
                <CardContent><p className="text-sm leading-6 text-muted-foreground">Create service listings, show your work and make it easier for clients to find you.</p><Link to="/p/gigs" className="mt-4 inline-flex items-center text-sm font-semibold text-primary hover:underline">Browse services <ArrowRight className="ml-1 h-4 w-4" /></Link></CardContent>
              </Card>
              <Card className="border-border/70 shadow-sm transition-shadow hover:shadow-md">
                <CardHeader><div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10"><Shield className="h-5 w-5 text-primary" /></div><CardTitle className="text-lg">Order payment support</CardTitle></CardHeader>
                <CardContent><p className="text-sm leading-6 text-muted-foreground">Use the platform's SafePay order process and review the payment terms before confirming an order.</p><Link to="/blog/complete-guide-secure-payments-naijalancers" className="mt-4 inline-flex items-center text-sm font-semibold text-primary hover:underline">Understand payments <ArrowRight className="ml-1 h-4 w-4" /></Link></CardContent>
              </Card>
              <Card className="border-border/70 shadow-sm transition-shadow hover:shadow-md">
                <CardHeader><div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10"><Award className="h-5 w-5 text-primary" /></div><CardTitle className="text-lg">Build your skills</CardTitle></CardHeader>
                <CardContent><p className="text-sm leading-6 text-muted-foreground">Discover approved courses from instructors and keep developing your professional skills.</p><Link to="/courses" className="mt-4 inline-flex items-center text-sm font-semibold text-primary hover:underline">Explore courses <ArrowRight className="ml-1 h-4 w-4" /></Link></CardContent>
              </Card>
              <Card className="border-border/70 shadow-sm transition-shadow hover:shadow-md">
                <CardHeader><div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10"><Users className="h-5 w-5 text-primary" /></div><CardTitle className="text-lg">Join expert classes</CardTitle></CardHeader>
                <CardContent><p className="text-sm leading-6 text-muted-foreground">Find live and upcoming sessions led by professionals with practical experience.</p><Link to="/expert-class" className="mt-4 inline-flex items-center text-sm font-semibold text-primary hover:underline">Explore expert classes <ArrowRight className="ml-1 h-4 w-4" /></Link></CardContent>
              </Card>
              <Card className="border-border/70 shadow-sm transition-shadow hover:shadow-md">
                <CardHeader><div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10"><Building2 className="h-5 w-5 text-primary" /></div><CardTitle className="text-lg">Grow your business</CardTitle></CardHeader>
                <CardContent><p className="text-sm leading-6 text-muted-foreground">Build your presence, connect with clients and manage your work through one marketplace.</p><Link to="/signup?intent=earn" className="mt-4 inline-flex items-center text-sm font-semibold text-primary hover:underline">Create a profile <ArrowRight className="ml-1 h-4 w-4" /></Link></CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* WhatsApp Share CTA */}
      <WhatsAppShareCTA />

      {/* Latest from the Blog */}
      <section className="py-16 bg-background border-t border-border">
        <div className="container mx-auto px-6">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-2xl md:text-3xl font-bold text-foreground">Latest from the Blog</h2>
                <p className="text-muted-foreground mt-1">Guides, playbooks and freelance tips from the team.</p>
              </div>
              <Link to="/blog" className="text-sm font-medium text-primary hover:underline flex items-center gap-1">
                View all <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid md:grid-cols-3 gap-6">
              {BLOG_POSTS.slice(0, 3).map((post) => (
                <Link key={post.slug} to={`/blog/${post.slug}`} className="group">
                  <Card className="h-full transition-all hover:shadow-md hover:border-primary/40">
                    <CardContent className="p-5 space-y-3">
                      <Badge variant="secondary">{post.category}</Badge>
                      <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-2">
                        {post.title}
                      </h3>
                      <p className="text-sm text-muted-foreground line-clamp-3">{post.description}</p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
                        <Clock className="w-3 h-3" />
                        {post.readTime}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Balanced closing call to action */}
      <section className="bg-primary py-14 text-primary-foreground sm:py-16">
        <div className="container mx-auto px-4 text-center sm:px-6">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Your next opportunity starts here.</h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 opacity-90 sm:text-lg">Join NaijaLancers to discover work, showcase your services or find the right professional for your next project.</p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <BrandButton asChild size="lg" variant="secondary"><Link to="/signup?intent=earn">Join as a freelancer <ArrowRight className="ml-2 h-4 w-4" /></Link></BrandButton>
            <BrandButton asChild size="lg" variant="outline" className="border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground/10"><Link to="/signup?intent=hire">Join as a client</Link></BrandButton>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-muted/50 border-t border-border py-12">
        <div className="container mx-auto px-6">
          <div className="max-w-6xl mx-auto">
            <div className="grid md:grid-cols-5 gap-8 mb-8">
              <div>
                <Logo />
                <p className="text-sm text-muted-foreground mt-4">
                  A marketplace connecting freelancers, clients and opportunities.
                </p>
              </div>

              <div>
                <h4 className="font-semibold mb-4">Platform</h4>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li><Link to="/jobs" className="hover:text-primary">Find Jobs</Link></li>
                  <li><Link to="/experts" className="hover:text-primary">Hire Experts</Link></li>
                  <li><Link to="/courses" className="hover:text-primary">Courses</Link></li>
                  <li><Link to="/expert-class" className="hover:text-primary">Expert Classes</Link></li>
                  <li><Link to="/earn" className="hover:text-primary">Earn Money</Link></li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold mb-4">Developers</h4>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li><Link to="/developers" className="hover:text-primary flex items-center gap-1.5"><Code2 className="w-3.5 h-3.5" /> API Documentation</Link></li>
                  <li><Link to="/developers#playground" className="hover:text-primary">API Playground</Link></li>
                  <li><Link to="/developers#webhooks" className="hover:text-primary">Webhooks</Link></li>
                  <li><Link to="/developers#pricing" className="hover:text-primary">Pricing</Link></li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold mb-4">Company</h4>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li><Link to="/blog" className="hover:text-primary">Blog</Link></li>
                  <li><Link to="/terms-conditions" className="hover:text-primary">Terms & Conditions</Link></li>
                  <li><Link to="/privacy-policy" className="hover:text-primary">Privacy Policy</Link></li>
                  <li><Link to="/faq" className="hover:text-primary">FAQ</Link></li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold mb-4">Contact</h4>
                <ul className="space-y-3 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Phone className="w-4 h-4" />
                    <button onClick={handleWhatsApp} className="hover:text-primary">
                      08167140857
                    </button>
                  </li>
                  <li className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4" />
                    <button onClick={handleWhatsApp} className="hover:text-primary">
                      WhatsApp
                    </button>
                  </li>
                </ul>
              </div>
            </div>

            <div className="border-t border-border pt-8">
              <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <p className="text-sm text-muted-foreground">
                  © {new Date().getFullYear()} NaijaLancers. All rights reserved.
                </p>
                <div className="flex gap-4">
                  <button 
                    onClick={() => handleSocialLink('https://www.facebook.com/groups/naijalancers')}
                    className="text-muted-foreground hover:text-primary transition-colors"
                    aria-label="Facebook"
                  >
                    <Facebook className="w-5 h-5" />
                  </button>
                  <button 
                    onClick={() => handleSocialLink('https://www.youtube.com/@naijalancers')}
                    className="text-muted-foreground hover:text-primary transition-colors"
                    aria-label="YouTube"
                  >
                    <Youtube className="w-5 h-5" />
                  </button>
                  <button 
                    onClick={() => handleSocialLink('https://linkedin.com/company/naijalancers')}
                    className="text-muted-foreground hover:text-primary transition-colors"
                    aria-label="LinkedIn"
                  >
                    <Linkedin className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Removed StickyMobileCTA - duplicated hero CTAs */}
    </div>
  )
}

export default Index
