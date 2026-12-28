import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GraduationCap, Star, Clock, ArrowRight } from "lucide-react";
import { formatPriceForDisplay } from "@/components/CurrencyDisplay";
import { useUserCountry } from "@/hooks/useUserCountry";

export default function PublicCourses() {
  const { isNigerian } = useUserCountry();
  const { data: courses = [], isLoading, error } = useQuery({
    queryKey: ["public-courses-directory"],
    queryFn: async () => {
      const { data, error } = await supabase.from("courses")
        .select("id, title, description, price, thumbnail_url, average_rating, review_count, duration_hours, level, course_category, instructor_name, created_at, enrollment_count, is_demo")
        .eq("status", "active").eq("moderation_status", "approved")
        .order("created_at", { ascending: false }).limit(60);
      if (error) throw error;
      return data || [];
    },
    staleTime: 60_000,
  });
  return <>
    <Helmet><title>Online Courses | NaijaLancers</title><meta name="description" content="Discover practical online courses from instructors on NaijaLancers. Browse course details and enroll to build your skills." /><link rel="canonical" href="https://naijalancers.name.ng/courses" /></Helmet>
    <main className="min-h-screen bg-background">
      <section className="bg-gradient-to-br from-primary/10 via-background to-background border-b"><div className="container mx-auto px-4 py-12 max-w-6xl">
        <Badge variant="outline" className="mb-3">NaijaLancers Product</Badge>
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5"><div className="max-w-2xl"><div className="flex items-center gap-2 text-primary mb-3"><GraduationCap className="h-6 w-6" /><span className="font-semibold">Courses</span></div><h1 className="text-3xl md:text-4xl font-bold mb-3">Learn practical skills at your pace</h1><p className="text-muted-foreground">Explore instructor-led courses, compare topics and prices, and enroll when you are ready. Course lessons are available only to enrolled learners.</p></div><Button asChild><Link to="/signup">Become a learner <ArrowRight className="h-4 w-4 ml-2" /></Link></Button></div>
      </div></section>
      <section className="container mx-auto px-4 py-10 max-w-6xl">
        <div className="flex items-center justify-between mb-6"><div><h2 className="text-2xl font-bold">Available courses</h2><p className="text-sm text-muted-foreground">Public course information only</p></div><Button variant="outline" asChild><Link to="/expert-class">Explore Expert Classes</Link></Button></div>
        {isLoading ? <p className="py-12 text-center text-muted-foreground">Loading courses…</p> : error ? <p className="py-12 text-center text-muted-foreground">Courses are temporarily unavailable. Please try again later.</p> : courses.length === 0 ? <Card><CardContent className="py-12 text-center"><GraduationCap className="h-10 w-10 mx-auto mb-3 text-muted-foreground" /><h3 className="font-semibold">No published courses yet</h3><p className="text-sm text-muted-foreground mt-1">Please check back soon.</p></CardContent></Card> :
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">{courses.map(course => <Card key={course.id} className="overflow-hidden">
            {course.thumbnail_url && <img src={course.thumbnail_url} alt={course.title} className="w-full h-44 object-cover" loading="lazy" />}
            <CardHeader className="space-y-2"><div className="flex gap-2 flex-wrap">{course.course_category && <Badge variant="secondary">{course.course_category}</Badge>}{course.level && <Badge variant="outline">{course.level}</Badge>}</div><h3 className="font-semibold text-lg leading-snug">{course.title}</h3><p className="text-sm text-muted-foreground line-clamp-3">{course.description}</p></CardHeader>
            <CardContent className="space-y-3"><div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">{course.average_rating > 0 && <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />{Number(course.average_rating).toFixed(1)} ({course.review_count || 0})</span>}{course.duration_hours && <span className="inline-flex items-center gap-1"><Clock className="h-4 w-4" />{course.duration_hours} hrs</span>}</div><p className="text-xl font-bold text-primary">{formatPriceForDisplay(course.price, isNigerian)}</p><p className="text-xs text-muted-foreground">Instructor: {course.instructor_name || "NaijaLancers instructor"}</p><Button asChild className="w-full"><Link to={`/p/course/${course.id}`}>View course details <ArrowRight className="h-4 w-4 ml-2" /></Link></Button></CardContent>
          </Card>)}</div>}
      </section>
    </main>
  </>;
}
