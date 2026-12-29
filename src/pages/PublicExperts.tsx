import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Helmet } from 'react-helmet-async';
import { Logo } from '@/components/ui/logo';
import { BrandButton } from '@/components/ui/brand-button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryChips } from '@/components/experts/CategoryChips';
import { ArrowLeft, Star, MapPin, Lock } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

interface Expert {
  user_id: string;
  username: string | null;
  full_name: string;
  profession: string | null;
  bio: string | null;
  profile_picture_url: string | null;
  state_name: string | null;
  average_rating: number | null;
  rating_count: number | null;
  skill_category: string | null;
  years_experience: number | null;
  is_verified_expert: boolean;
}

const PublicExperts = () => {
  const [selectedCategory, setSelectedCategory] = useState('all');

  const { data: experts, isLoading, error, refetch } = useQuery({
    queryKey: ['public-experts'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_experts' as any);
      if (error) throw error;
      return (data || []) as Expert[];
    },
    staleTime: 1000 * 60 * 5,
  });

  const filteredExperts = useMemo(() => {
    if (!experts) return [];
    if (selectedCategory === 'all') return experts;
    return experts.filter(expert => expert.profession === selectedCategory);
  }, [experts, selectedCategory]);

  const expertCounts = useMemo(() => {
    if (!experts) return {};
    const counts: Record<string, number> = {};
    experts.forEach(expert => {
      if (expert.profession) {
        counts[expert.profession] = (counts[expert.profession] || 0) + 1;
      }
    });
    return counts;
  }, [experts]);

  const structuredData = filteredExperts.length > 0
    ? {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "name": "Freelance Experts on NaijaLancers",
        "description": "Browse public professional profiles and discover Nigerian freelancers available for projects.",
        "numberOfItems": filteredExperts.length,
        "itemListElement": filteredExperts.slice(0, 10).map((expert, index) => ({
          "@type": "ListItem",
          "position": index + 1,
          "item": {
            "@type": "Person",
            "name": expert.full_name,
            "jobTitle": expert.profession,
            "image": expert.profile_picture_url || undefined,
            "url": `https://naijalancers.name.ng/p/expert/${expert.username || expert.user_id}`
          }
        }))
      }
    : {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": "Find and Hire Freelance Experts in Nigeria | NaijaLancers",
        "description": "A public directory for discovering Nigerian freelance professionals, understanding how to hire them, and finding freelance services.",
        "url": "https://naijalancers.name.ng/p/experts",
        "isPartOf": { "@type": "WebSite", "name": "NaijaLancers", "url": "https://naijalancers.name.ng" }
      };

  return (
    <>
      <Helmet>
        <title>Find and Hire Freelance Experts in Nigeria | NaijaLancers</title>
        <meta name="description" content="Discover Nigerian freelance experts in design, development, writing, marketing and more. Compare professional profiles, skills and reviews on NaijaLancers." />
        <meta name="robots" content="index, follow, max-image-preview:large" />
        <link rel="canonical" href="https://naijalancers.name.ng/p/experts" />
        <meta property="og:title" content="Find and Hire Freelance Experts in Nigeria | NaijaLancers" />
        <meta property="og:description" content="Discover professional profiles and connect with Nigerian freelancers for your projects." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://naijalancers.name.ng/p/experts" />
        <meta property="og:site_name" content="NaijaLancers" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content="Find Freelance Experts in Nigeria | NaijaLancers" />
        <meta name="twitter:description" content="Browse Nigerian professionals by skill and experience." />
        <script type="application/ld+json">{JSON.stringify(structuredData)}</script>
      </Helmet>
      <div className="min-h-screen bg-background">
        <nav className="sticky top-0 bg-background/95 backdrop-blur-md border-b border-border z-50 shadow-sm">
          <div className="flex items-center justify-between px-4 py-3">
            <Link to="/" className="flex items-center gap-2">
              <ArrowLeft className="h-5 w-5" />
              <Logo />
            </Link>
            <div className="flex items-center gap-2">
              <BrandButton variant="ghost" asChild size="sm">
                <Link to="/login">Log In</Link>
              </BrandButton>
              <BrandButton asChild size="sm">
                <Link to="/signup">Sign Up</Link>
              </BrandButton>
            </div>
          </div>
        </nav>

        <main className="container mx-auto px-4 py-6 max-w-6xl">
          <header className="mb-6 max-w-3xl">
            <h1 className="text-2xl font-bold mb-2">Find and Hire Freelance Experts in Nigeria</h1>
            <p className="text-muted-foreground">
              Explore public profiles of Nigerian professionals across different fields. Review each
              expert's skills, experience, location and available profile information to find people
              whose expertise matches your project. You can also
              <Link to="/p/gigs" className="text-primary hover:underline mx-1">browse freelance services</Link>
              when you already know the task you need completed.
            </p>
          </header>

          <CategoryChips
            selected={selectedCategory}
            onSelect={setSelectedCategory}
            expertCounts={expertCounts}
          />

          <Card className="mb-6 mt-4 bg-primary/5 border-primary/20">
            <CardContent className="p-4 flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-primary" />
                <span className="text-sm">Create a free account to contact experts and discuss your project.</span>
              </div>
              <BrandButton asChild size="sm">
                <Link to="/signup">Create Free Account</Link>
              </BrandButton>
            </CardContent>
          </Card>

          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-48 rounded-xl" />
              ))}
            </div>
          ) : error ? (
            <div role="status" className="rounded-xl border border-border p-6 text-center">
              <h2 className="font-semibold mb-2">Expert profiles are temporarily unavailable</h2>
              <p className="text-sm text-muted-foreground mb-4">
                The public expert directory is available, but profiles could not be loaded right now.
                You can browse freelance services while we restore the directory.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <BrandButton size="sm" onClick={() => refetch()}>Try again</BrandButton>
                <BrandButton asChild size="sm" variant="outline">
                  <Link to="/p/gigs">Browse freelance services</Link>
                </BrandButton>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredExperts.map((expert) => (
                <Link key={expert.user_id} to={`/p/expert/${encodeURIComponent(expert.username || expert.user_id)}`}>
                  <Card className="overflow-hidden hover:shadow-lg transition-shadow h-full">
                    <CardContent className="p-4">
                      <div className="flex items-start gap-4">
                        <Avatar className="h-16 w-16">
                          <AvatarImage
                            src={expert.profile_picture_url || undefined}
                            alt={expert.full_name ? `Profile photo of ${expert.full_name}` : 'Freelance expert profile photo'}
                          />
                          <AvatarFallback className="text-lg">
                            {expert.full_name?.charAt(0) || 'E'}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h2 className="font-semibold truncate">{expert.full_name}</h2>
                            <Badge variant="secondary" className="shrink-0">Expert</Badge>
                          </div>
                          <p className="text-sm text-muted-foreground truncate">{expert.profession}</p>
                          {expert.skill_category && <Badge variant="outline" className="mt-1 text-xs">{expert.skill_category}</Badge>}
                          {expert.is_verified_expert && <Badge variant="outline" className="mt-1 text-xs">Verified Expert</Badge>}
                          {expert.years_experience != null && <p className="text-xs text-muted-foreground mt-1">{expert.years_experience} years experience</p>}
                          {expert.state_name && (
                            <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                              <MapPin className="h-3 w-3" />
                              <span>{expert.state_name}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <p className="text-sm text-muted-foreground line-clamp-2 mt-3">
                        {expert.bio || 'Freelance expert on NaijaLancers'}
                      </p>

                      <div className="flex items-center gap-4 mt-4 pt-4 border-t">
                        <div className="flex items-center gap-1">
                          <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                          <span className="text-sm font-medium">
                            {Number(expert.rating_count || 0) > 0 ? expert.average_rating?.toFixed(1) : 'New'}
                          </span>
                        </div>
                        <Badge variant="secondary" className="text-xs">
                          {Number(expert.rating_count || 0) > 0 ? `${expert.rating_count} reviews` : 'No reviews yet'}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}

          {filteredExperts.length === 0 && !isLoading && !error && (
            <Card className="mt-4 border-dashed">
              <CardContent className="px-6 py-10 text-center">
                <h2 className="text-xl font-semibold mb-2">
                  {experts?.length ? 'No experts in this category yet' : 'The public expert directory is growing'}
                </h2>
                <p className="text-muted-foreground max-w-2xl mx-auto mb-5">
                  {experts?.length
                    ? 'Try another professional category to see the public profiles available there.'
                    : 'Professionals choose whether their profile can appear in this public directory. While more experts make their profiles public, you can explore published freelance services, post a project, or create your professional profile on NaijaLancers.'}
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <BrandButton asChild size="sm">
                    <Link to="/p/gigs">Explore freelance services</Link>
                  </BrandButton>
                  <BrandButton asChild size="sm" variant="outline">
                    <Link to="/signup">Create your free account</Link>
                  </BrandButton>
                </div>
              </CardContent>
            </Card>
          )}

          <section className="mt-12 border-t border-border pt-8">
            <h2 className="text-xl font-semibold mb-3">How to find the right freelance expert</h2>
            <p className="text-muted-foreground mb-4">
              NaijaLancers is a Nigerian freelance marketplace where clients can discover independent
              professionals and freelancers can present their skills to potential customers. Public
              expert profiles may include a professional title, skills, work experience, location,
              portfolio information and customer ratings when those details have been shared by the
              profile owner. Use the category filters when public profiles are available, then review
              each person's experience and portfolio before starting a conversation.
              <br />
              <br />
              Before you hire, describe the work clearly, agree on the deliverables, timeline and
              budget, and keep important project decisions in writing. Do not share passwords or
              sensitive account credentials with a prospective freelancer. You can also browse
              published freelance services if you prefer to choose a defined service rather than
              contact a professional directly.
            </p>
            <div className="flex flex-wrap gap-4 text-sm">
              <Link to="/p/gigs" className="text-primary hover:underline">Browse freelance services</Link>
              <Link to="/p/jobs" className="text-primary hover:underline">Explore freelance jobs</Link>
              <Link to="/blog/how-to-hire-trusted-freelancers-in-nigeria" className="text-primary hover:underline">Read the hiring guide</Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 mt-8">
              <div>
                <h3 className="font-semibold mb-2">Professional categories</h3>
                <p className="text-sm text-muted-foreground">
                  NaijaLancers supports professionals offering services such as graphic design,
                  software and website development, writing, digital marketing, business support,
                  and other specialist skills. Actual public profiles appear here only when their
                  owners enable public visibility.
                </p>
              </div>
              <div>
                <h3 className="font-semibold mb-2">For freelancers and experts</h3>
                <p className="text-sm text-muted-foreground">
                  Create an account, complete your professional profile, add accurate skills and
                  experience, and choose whether to make your profile visible in the public expert
                  directory. A complete and honest profile helps potential clients understand
                  what you can deliver.
                </p>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  );
};

export default PublicExperts;
