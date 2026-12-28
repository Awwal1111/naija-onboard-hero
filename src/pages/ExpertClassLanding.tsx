import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Helmet } from 'react-helmet-async';
import { Calendar, Clock, Search, Users, Video, ArrowRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

type PublicClass = {
  id: string;
  expert_id: string;
  title: string;
  description: string | null;
  class_type: string;
  status: string;
  scheduled_start: string | null;
  duration_minutes: number | null;
  max_participants: number | null;
  current_participants: number | null;
  is_free: boolean | null;
  price: number | null;
  category: string | null;
  thumbnail_url: string | null;
  expert?: { full_name: string | null; profile_picture_url: string | null };
};

export default function ExpertClassLanding() {
  const [search, setSearch] = useState('');
  const { data: classes = [], isLoading, isError } = useQuery({
    queryKey: ['public-expert-class-listing'],
    queryFn: async () => {
      const now = new Date().toISOString();
      const { data, error } = await supabase
        .from('expert_classes')
        .select('id, expert_id, title, description, class_type, status, scheduled_start, duration_minutes, max_participants, current_participants, is_free, price, category, thumbnail_url')
        .or(`status.eq.live,and(status.eq.scheduled,scheduled_start.gt.${now})`)
        .order('scheduled_start', { ascending: true })
        .limit(48);
      if (error) throw error;
      const rows = data || [];
      const expertIds = [...new Set(rows.map((item) => item.expert_id))];
      const { data: profiles } = expertIds.length
        ? await supabase.from('profiles').select('user_id, full_name, profile_picture_url').in('user_id', expertIds)
        : { data: [] };
      return rows.map((item) => ({
        ...item,
        expert: profiles?.find((profile) => profile.user_id === item.expert_id) || undefined,
      })) as PublicClass[];
    },
    staleTime: 45_000,
  });

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return classes;
    return classes.filter((item) =>
      [item.title, item.description, item.category, item.expert?.full_name]
        .some((value) => value?.toLowerCase().includes(term))
    );
  }, [classes, search]);

  return (
    <>
      <Helmet>
        <title>Expert Classes | NaijaLancers</title>
        <meta name="description" content="Discover live and upcoming expert-led classes on NaijaLancers." />
        <link rel="canonical" href="https://naijalancers.name.ng/expert-class" />
      </Helmet>
      <main className="min-h-screen bg-background">
        <section className="bg-gradient-to-br from-primary/10 via-background to-background px-4 py-14 sm:py-20">
          <div className="mx-auto max-w-6xl">
            <Link to="/" className="text-sm font-medium text-primary hover:underline">NaijaLancers</Link>
            <div className="mt-6 max-w-3xl">
              <Badge variant="secondary" className="mb-4"><Video className="mr-1 h-3.5 w-3.5" /> Learn directly from experts</Badge>
              <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Join live classes. Learn from people doing the work.</h1>
              <p className="mt-4 max-w-2xl text-muted-foreground">Find practical live and upcoming sessions hosted by experts. Sign in to join a class or manage the sessions you teach.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild><Link to="/signup">Join NaijaLancers <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
                <Button asChild variant="outline"><Link to="/expert-class/manage">Teach or manage classes</Link></Button>
              </div>
            </div>
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-4 py-10">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-2xl font-bold">Live and upcoming classes</h2><p className="text-sm text-muted-foreground">Public class details only. The classroom stays protected.</p></div>
            <div className="relative w-full sm:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search classes or experts" className="pl-9" /></div>
          </div>
          {isLoading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[1,2,3].map((n) => <Skeleton key={n} className="h-72 rounded-xl" />)}</div>
          : isError ? <Card><CardContent className="py-10 text-center text-muted-foreground">Classes are temporarily unavailable. Please try again shortly.</CardContent></Card>
          : filtered.length === 0 ? <Card><CardContent className="py-12 text-center"><Calendar className="mx-auto mb-3 h-10 w-10 text-muted-foreground" /><p className="font-semibold">No live or upcoming classes yet</p><p className="mt-1 text-sm text-muted-foreground">Please check back later.</p></CardContent></Card>
          : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((item) => <Card key={item.id} className="overflow-hidden">
                {item.thumbnail_url ? <img src={item.thumbnail_url} alt={item.title} loading="lazy" className="h-44 w-full object-cover" /> : <div className="flex h-44 items-center justify-center bg-muted"><Video className="h-12 w-12 text-muted-foreground" /></div>}
                <CardHeader className="space-y-2">
                  <div className="flex flex-wrap gap-2"><Badge variant={item.status === 'live' ? 'destructive' : 'secondary'}>{item.status === 'live' ? 'Live now' : 'Upcoming'}</Badge>{item.category && <Badge variant="outline">{item.category}</Badge>}</div>
                  <h3 className="line-clamp-2 text-lg font-semibold">{item.title}</h3>
                  <p className="line-clamp-3 text-sm text-muted-foreground">{item.description || 'A practical session hosted by a NaijaLancers expert.'}</p>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-sm font-medium">{item.expert?.full_name || 'NaijaLancers Expert'}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">{item.scheduled_start && <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{new Date(item.scheduled_start).toLocaleString()}</span>}{item.duration_minutes && <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{item.duration_minutes} min</span>}<span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{item.current_participants || 0}/{item.max_participants || '—'}</span></div>
                  <p className="font-semibold text-primary">{item.is_free ? 'Free' : `₦${Number(item.price || 0).toLocaleString()}`}</p>
                </CardContent>
                <CardFooter><Button asChild className="w-full"><Link to="/login">Sign in to join <ArrowRight className="ml-2 h-4 w-4" /></Link></Button></CardFooter>
              </Card>)}
            </div>}
        </section>
      </main>
    </>
  );
}
