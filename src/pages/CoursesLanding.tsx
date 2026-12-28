import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Helmet } from 'react-helmet-async';
import { ArrowRight, BookOpen, GraduationCap, Search, Star, Clock } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { formatNCDisplay } from '@/components/CurrencyDisplay';

type PublicCourse = {
  id: string;
  title: string;
  description: string;
  price: number;
  thumbnail_url: string | null;
  average_rating: number | null;
  review_count: number | null;
  duration_hours: number | null;
  level: string | null;
  course_category: string | null;
  instructor_name: string | null;
  enrollment_count: number | null;
  is_demo: boolean | null;
};

export default function CoursesLanding() {
  const [search, setSearch] = useState('');
  const { data: courses = [], isLoading, isError } = useQuery({
    queryKey: ['public-course-catalog'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('courses')
        .select('id, title, description, price, thumbnail_url, average_rating, review_count, duration_hours, level, course_category, instructor_name, enrollment_count, is_demo')
        .eq('status', 'active')
        .eq('moderation_status', 'approved')
        .order('created_at', { ascending: false })
        .limit(48);
      if (error) throw error;
      return (data || []) as PublicCourse[];
    },
    staleTime: 60_000,
  });

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return courses;
    return courses.filter((course) =>
      [course.title, course.description, course.course_category, course.instructor_name]
        .some((value) => value?.toLowerCase().includes(term))
    );
  }, [courses, search]);

  return (
    <>
      <Helmet>
        <title>Online Courses | NaijaLancers</title>
        <meta name="description" content="Discover practical courses from Nigerian instructors and build skills for work, freelancing and business." />
        <link rel="canonical" href="https://naijalancers.name.ng/courses" />
      </Helmet>
      <main className="min-h-screen bg-background">
        <section className="border-b bg-gradient-to-br from-primary/10 via-background to-background px-4 py-14 sm:py-20">
          <div className="mx-auto max-w-6xl">
            <Link to="/" className="text-sm font-medium text-primary hover:underline">NaijaLancers</Link>
            <div className="mt-6 max-w-3xl">
              <Badge variant="secondary" className="mb-4"><GraduationCap className="mr-1 h-3.5 w-3.5" /> Learn and grow</Badge>
              <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Learn practical skills. Build your next opportunity.</h1>
              <p className="mt-4 max-w-2xl text-muted-foreground">Explore courses shared by instructors, strengthen your skills and take the next step in your career or freelance journey.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild><Link to="/signup">Become a learner <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
                <Button asChild variant="outline"><Link to="/courses/manage">Instructor dashboard</Link></Button>
              </div>
            </div>
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-4 py-10">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-2xl font-bold">Explore courses</h2><p className="text-sm text-muted-foreground">Only approved courses are shown here.</p></div>
            <div className="relative w-full sm:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search courses" className="pl-9" /></div>
          </div>
          {isLoading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[1,2,3].map((n) => <Skeleton key={n} className="h-72 rounded-xl" />)}</div>
          : isError ? <Card><CardContent className="py-10 text-center text-muted-foreground">Courses are temporarily unavailable. Please try again shortly.</CardContent></Card>
          : filtered.length === 0 ? <Card><CardContent className="py-12 text-center"><BookOpen className="mx-auto mb-3 h-10 w-10 text-muted-foreground" /><p className="font-semibold">No courses found</p><p className="mt-1 text-sm text-muted-foreground">Try another search or check back later.</p></CardContent></Card>
          : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((course) => <Card key={course.id} className="overflow-hidden">
                {course.thumbnail_url ? <img src={course.thumbnail_url} alt={course.title} loading="lazy" className="h-44 w-full object-cover" /> : <div className="flex h-44 items-center justify-center bg-muted"><GraduationCap className="h-12 w-12 text-muted-foreground" /></div>}
                <CardHeader className="space-y-2">
                  <div className="flex flex-wrap gap-2">{course.course_category && <Badge variant="secondary">{course.course_category}</Badge>}{course.level && <Badge variant="outline">{course.level}</Badge>}{course.is_demo && <Badge variant="outline">Demo</Badge>}</div>
                  <h3 className="line-clamp-2 text-lg font-semibold">{course.title}</h3>
                  <p className="line-clamp-3 text-sm text-muted-foreground">{course.description}</p>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex items-center justify-between gap-2"><span className="text-lg font-bold text-primary">{formatNCDisplay(Number(course.price || 0))}</span><span className="flex items-center gap-1 text-xs text-muted-foreground">{course.average_rating ? <><Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />{Number(course.average_rating).toFixed(1)} ({course.review_count || 0})</> : 'New course'}</span></div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">{course.duration_hours ? <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{course.duration_hours} hours</span> : null}{course.instructor_name && <span className="truncate">By {course.instructor_name}</span>}</div>
                </CardContent>
                <CardFooter><Button asChild className="w-full"><Link to={`/p/course/${course.id}`}>View course <ArrowRight className="ml-2 h-4 w-4" /></Link></Button></CardFooter>
              </Card>)}
            </div>}
        </section>
      </main>
    </>
  );
}
