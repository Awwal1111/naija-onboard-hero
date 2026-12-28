import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Video, ArrowRight, CalendarDays } from "lucide-react";
import { useExpertClasses } from "@/hooks/useExpertClasses";
import { ClassCard } from "@/components/ClassCard";
import { useAuth } from "@/hooks/useAuth";

export default function PublicExpertClasses() {
  const { user } = useAuth();
  const { liveClasses, upcomingClasses, featuredClasses, isLoading } = useExpertClasses();
  const visible = [...liveClasses, ...upcomingClasses.filter(c => !liveClasses.some(l => l.id === c.id))];
  const featured = featuredClasses.filter(c => !visible.some(v => v.id === c.id));
  return <>
    <Helmet><title>Expert Classes | NaijaLancers</title><meta name="description" content="Discover live and upcoming expert-led classes on NaijaLancers. Browse schedules and prices before joining." /><link rel="canonical" href="https://naijalancers.name.ng/expert-class" /></Helmet>
    <main className="min-h-screen bg-background">
      <section className="bg-gradient-to-br from-primary/10 via-background to-background border-b"><div className="container mx-auto px-4 py-12 max-w-6xl">
        <Badge variant="outline" className="mb-3">NaijaLancers Product</Badge>
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5"><div className="max-w-2xl"><div className="flex items-center gap-2 text-primary mb-3"><Video className="h-6 w-6" /><span className="font-semibold">Expert Classes</span></div><h1 className="text-3xl md:text-4xl font-bold mb-3">Learn directly from experienced people</h1><p className="text-muted-foreground">Discover scheduled live classes, see who is teaching, and review the price and schedule before joining. Class rooms and recordings remain restricted to authorized participants.</p></div><Button asChild><Link to={user ? "/expert-class/manage" : "/login"}>{user ? "Manage my classes" : "Log in to participate"} <ArrowRight className="h-4 w-4 ml-2" /></Link></Button></div>
      </div></section>
      <section className="container mx-auto px-4 py-10 max-w-6xl">
        <div className="flex items-center justify-between mb-6"><div><h2 className="text-2xl font-bold">Live and upcoming classes</h2><p className="text-sm text-muted-foreground">Browse publicly; sign in to join</p></div><Button variant="outline" asChild><Link to="/courses">Explore Courses</Link></Button></div>
        {isLoading ? <p className="py-12 text-center text-muted-foreground">Loading classes…</p> : visible.length + featured.length === 0 ? <div className="rounded-xl border p-10 text-center"><CalendarDays className="h-10 w-10 mx-auto mb-3 text-muted-foreground" /><h3 className="font-semibold">No upcoming classes listed</h3><p className="text-sm text-muted-foreground mt-1">Please check back for new sessions.</p></div> : <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{[...visible, ...featured].map(item => <ClassCard key={item.id} classItem={item} />)}</div>}
      </section>
    </main>
  </>;
}
