import { useParams, useNavigate, Navigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Helmet } from 'react-helmet-async';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Star, MapPin, Briefcase, ArrowLeft, ExternalLink, Award } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { ExpertLevelBadge } from '@/components/profile/ExpertLevelBadge';
import { useState } from 'react';
import { HireContractDialog } from '@/components/hire/HireContractDialog';
import { useAuth } from '@/hooks/useAuth';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function PublicExpert() {
  const { userId: slug } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [showHire, setShowHire] = useState(false);

  const { data: expert, isLoading, error, refetch } = useQuery({
    queryKey: ['public-expert', slug],
    queryFn: async () => {
      if (!slug) return null;
      const { data, error } = await supabase.rpc('get_public_expert', { _slug: slug });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return row as any;
    },
  });

  const { data: certificates = [] } = useQuery({
    queryKey: ['public-expert-certs', expert?.user_id],
    enabled: !!expert?.user_id,
    queryFn: async () => {
      const { data } = await supabase
        .from('user_certificates')
        .select('id,title,issuer,credential_url')
        .eq('user_id', expert.user_id)
        .order('created_at', { ascending: false })
        .limit(20);
      return data || [];
    },
  });



  if (isLoading) {
    return (
      <div className="container max-w-4xl mx-auto py-8 px-4">
        <Skeleton className="h-8 w-32 mb-6" />
        <Card className="p-6">
          <div className="flex items-start gap-4">
            <Skeleton className="h-24 w-24 rounded-full" />
            <div className="flex-1 space-y-3">
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-20 w-full" />
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container max-w-4xl mx-auto py-8 px-4 text-center">
        <Helmet>
          <title>Expert profile temporarily unavailable | NaijaLancers</title>
          <meta name="description" content="This public expert profile is temporarily unavailable. Please try again shortly." />
        </Helmet>
        <h1 className="text-2xl font-bold mb-4">Expert profile temporarily unavailable</h1>
        <p className="text-muted-foreground mb-6">We couldn't load this profile right now. Please try again shortly.</p>
        <Button onClick={() => refetch()}>Try again</Button>
      </div>
    );
  }

  // Freelancers found by AI search / hiring lists are not always approved experts, so the
  // public expert lookup returns nothing for them. Signed-in users get the in-app profile.
  if (!expert && user && slug && UUID_RE.test(slug)) {
    return <Navigate to={`/profile/${slug}`} replace />;
  }

  if (!expert) {
    return (
      <div className="container max-w-4xl mx-auto py-8 px-4 text-center">
        <Helmet>
          <meta name="robots" content="noindex" />
        </Helmet>
        <h1 className="text-2xl font-bold mb-4">Expert Not Found</h1>
        <p className="text-muted-foreground mb-6">This expert profile is not available.</p>
        <Button onClick={() => navigate('/')}>Go Home</Button>
      </div>
    );
  }

  // Keep UUIDs as internal identifiers only. Public expert URLs use the member's
  // username, and legacy UUID links are redirected to that readable URL.
  if (expert.username && slug !== expert.username) {
    return <Navigate to={`/p/expert/${encodeURIComponent(expert.username)}`} replace />;
  }
  const canonicalUrl = `https://naijalancers.name.ng/p/expert/${encodeURIComponent(expert.username || slug || '')}`;
  const profession = expert.profession?.trim() || 'Freelancer';
  const profileDescription = (expert.bio?.trim()
    ? expert.bio.trim()
    : `View ${expert.full_name}'s ${profession} profile, skills and services on NaijaLancers, a freelance marketplace for Nigerian talent.`
  ).replace(/\s+/g, ' ').slice(0, 155);
  const isIndexableExpert = Boolean(
    expert.profession?.trim() &&
    ((expert.bio?.trim().length || 0) >= 60 || expert.profile_picture_url?.trim())
  );

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Person",
    "name": expert.full_name,
    "jobTitle": expert.profession,
    "description": expert.bio,
    "image": expert.profile_picture_url,
    "url": canonicalUrl,
    "address": expert.state_name ? {
      "@type": "PostalAddress",
      "addressRegion": expert.state_name,
      "addressLocality": expert.lga_name || expert.area || undefined,
      "addressCountry": "NG"
    } : undefined,
    "knowsAbout": expert.profession
  };

  const location = [expert.area, expert.lga_name, expert.state_name].filter(Boolean).join(', ');


  return (
    <>
      <Helmet>
        <title>{expert.full_name} - {profession} | NaijaLancers Expert</title>
        <meta name="description" content={profileDescription} />
        {!isIndexableExpert && <meta name="robots" content="noindex,follow" />}
        <link rel="canonical" href={canonicalUrl} />
        
        {/* OpenGraph tags */}
        <meta property="og:title" content={`${expert.full_name} - ${profession} | NaijaLancers`} />
        <meta property="og:description" content={profileDescription} />
        <meta property="og:image" content={expert.profile_picture_url || 'https://naijalancers.name.ng/logo.png'} />
        <meta property="og:type" content="profile" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:site_name" content="NaijaLancers" />
        
        {/* Twitter Card tags */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`${expert.full_name} - ${profession}`} />
        <meta name="twitter:description" content={profileDescription} />
        <meta name="twitter:image" content={expert.profile_picture_url || 'https://naijalancers.name.ng/logo.png'} />
        
        {/* Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify(structuredData)}
        </script>
      </Helmet>

      <div className="container max-w-4xl mx-auto py-8 px-4">
        <Button
          variant="ghost"
          onClick={() => navigate(-1)}
          className="mb-6"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>

        <Card className="p-6">
          <div className="flex flex-col md:flex-row items-start gap-6">
            <Avatar className="h-24 w-24">
              <AvatarImage src={expert.profile_picture_url || ''} alt={expert.full_name || 'Expert'} />
              <AvatarFallback className="text-2xl">
                {expert.full_name?.[0] || 'E'}
              </AvatarFallback>
            </Avatar>

            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-2">
                <h1 className="text-3xl font-bold">{expert.full_name}</h1>
                <Badge variant="secondary">Expert</Badge>
                {expert.is_verified_expert && <Badge variant="outline">Verified Expert</Badge>}
                <ExpertLevelBadge level={expert.expert_level} size="md" />
              </div>

              <div className="flex flex-wrap items-center gap-4 mb-4 text-muted-foreground">
                {expert.profession && (
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4" />
                    <span>{expert.profession}</span>
                  </div>
                )}
                {location && (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    <span>{location}</span>
                  </div>
                )}
                {Number(expert.average_rating) > 0 && (
                  <div className="flex items-center gap-2" aria-label={`Rated ${Number(expert.average_rating).toFixed(1)} out of 5`}>
                    <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                    <span>{Number(expert.average_rating).toFixed(1)} rating</span>
                  </div>
                )}
              </div>

              {expert.skill_category && (
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{expert.skill_category}</Badge>
                  {expert.years_experience != null && <Badge variant="outline">{expert.years_experience} years experience</Badge>}
                </div>
              )}

              {expert.bio && (
                <p className="text-muted-foreground mb-4">{expert.bio}</p>
              )}

              {expert.portfolio_link && (
                <a
                  href={expert.portfolio_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline mb-4 text-sm"
                >
                  Portfolio <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              <div className="flex gap-3 mt-4 flex-wrap">
                {!user ? (
                  <Button onClick={() => navigate('/signup')} size="lg">
                    Sign up to hire
                  </Button>
                ) : user.id === expert.user_id ? (
                  <Button onClick={() => navigate(`/profile/${expert.user_id}`)} size="lg">
                    Manage Your Profile
                  </Button>
                ) : (
                  <>
                    <Button onClick={() => setShowHire(true)} size="lg">
                      Hire {expert.full_name?.split(' ')[0] || 'Expert'}
                    </Button>
                    <Button onClick={() => navigate(`/chat/${expert.user_id}`)} variant="outline" size="lg">
                      Message
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </Card>

        {certificates.length > 0 && (
          <Card className="mt-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2"><Award className="h-4 w-4" />Certificates</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {certificates.map((c: any) => (
                  <li key={c.id} className="flex items-start justify-between gap-2 p-2 rounded-md border">
                    <div className="min-w-0">
                      <div className="font-medium text-sm">{c.title}</div>
                      {c.issuer && <div className="text-xs text-muted-foreground">{c.issuer}</div>}
                    </div>
                    {c.credential_url && (
                      <a href={c.credential_url} target="_blank" rel="noopener noreferrer" className="text-primary text-xs hover:underline inline-flex items-center gap-0.5">
                        View <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
        <nav aria-label="Explore more on NaijaLancers" className="mt-8 border-t pt-6">
          <h2 className="text-lg font-semibold mb-2">Explore more Nigerian freelance talent</h2>
          <p className="text-sm text-muted-foreground mb-3">
            Compare other professionals, browse services, or find project opportunities on NaijaLancers.
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <Link to="/p/experts" className="text-primary hover:underline">Browse all freelance experts</Link>
            <Link to="/p/gigs" className="text-primary hover:underline">Explore freelance services</Link>
            <Link to="/p/jobs" className="text-primary hover:underline">Find freelance jobs</Link>
            <Link to="/blog/how-to-hire-trusted-freelancers-in-nigeria" className="text-primary hover:underline">Read the hiring guide</Link>
          </div>
        </nav>
      </div>

      <HireContractDialog
        open={showHire}
        onOpenChange={setShowHire}
        expertId={expert.user_id}
        expertName={expert.full_name || 'Expert'}
      />
    </>
  );
}
