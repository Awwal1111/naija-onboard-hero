import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, MapPin, Calendar, Briefcase, Clock, Users, ExternalLink, Building2, FileText, Mail, MessageCircle, CheckCircle, XCircle, Download, Rocket } from "lucide-react";
import { JobBudgetDisplay } from "@/components/JobBudgetDisplay";
import { format, formatDistanceToNow } from "date-fns";
import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import jsPDF from "jspdf";
import { HireContractDialog } from "@/components/hire/HireContractDialog";

export default function JobDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [applyOpen, setApplyOpen] = useState(false);
  const [jobBoostOpen, setJobBoostOpen] = useState(false);
  const [jobBoostAmount, setJobBoostAmount] = useState("200");
  const [jobBoostDuration, setJobBoostDuration] = useState("7");
  const [jobBoosting, setJobBoosting] = useState(false);
  const [hireApplicant, setHireApplicant] = useState<any>(null);
  const [applicationData, setApplicationData] = useState({
    cover_letter: "",
    resume_url: "",
    expected_salary: "",
    availability_date: "",
    portfolio_urls: [] as string[],
    proposed_contract_type: "fixed" as "fixed" | "hourly" | "milestone",
    proposed_rate: "",
    proposed_duration_days: "",
  });


  const { data: job, isLoading } = useQuery({
    queryKey: ["job", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("job_posts")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;

      // Fetch poster profile separately (no FK to public.profiles)
      const { data: poster } = await supabase
        .from("profiles")
        .select("full_name, username, profile_picture_url")
        .eq("user_id", data.user_id)
        .maybeSingle();

      // Fire-and-forget view increment
      supabase
        .from("job_posts")
        .update({ views_count: (data.views_count || 0) + 1 })
        .eq("id", id)
        .then(() => {}, () => {});

      return { ...data, profiles: poster || null };
    },
  });


  const { data: hasApplied } = useQuery({
    queryKey: ["has-applied", id],
    queryFn: async () => {
      if (!user) return false;
      const { data } = await supabase
        .from("job_post_applications")
        .select("id, status")
        .eq("job_post_id", id)
        .eq("applicant_id", user.id)
        .single();
      return data;
    },
    enabled: !!user,
  });
  const isOwner = !!user && !!job && job.user_id === user.id;

  const isDeadlinePassed = !!job?.application_deadline &&
    new Date(job.application_deadline).getTime() <= Date.now();
  const isApplicationClosed = !!job && (
    job.status !== "open" ||
    isDeadlinePassed ||
    job.moderation_status !== "approved"
  );

  const handleJobBoost = async () => {
    if (!job || !isOwner) return;
    const amount = Number(jobBoostAmount);
    const duration = Number(jobBoostDuration);
    if (!Number.isFinite(amount) || amount < 200 || amount > 1000000 || Math.round(amount * 100) !== amount * 100) {
      toast({ title: "Check boost amount", description: "Enter an amount from ₦200 to ₦1,000,000, up to 2 decimal places.", variant: "destructive" });
      return;
    }
    if (![1, 7, 30].includes(duration)) {
      toast({ title: "Choose a valid duration", description: "Select 1, 7 or 30 days.", variant: "destructive" });
      return;
    }
    setJobBoosting(true);
    const { data, error } = await (supabase as any).rpc("boost_job_post", {
      p_job_post_id: job.id,
      p_amount: amount,
      p_duration_days: duration,
    });
    setJobBoosting(false);
    if (error || !(data as any)?.success) {
      toast({ title: "Job boost failed", description: error?.message || (data as any)?.error || "The boost could not be completed.", variant: "destructive" });
      return;
    }
    toast({ title: "Job promotion activated", description: `₦${amount.toLocaleString("en-NG")} was deducted from your NaijaLancers wallet. Your job is promoted for ${duration} day(s).` });
    setJobBoostOpen(false);
    await queryClient.invalidateQueries({ queryKey: ["job", id] });
    await queryClient.invalidateQueries({ queryKey: ["personalized-job-posts"] });
  };

  const { data: applications, refetch: refetchApplications } = useQuery({
    queryKey: ["job-applications", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("job_post_applications")
        .select("id, applicant_id, cover_letter, resume_url, expected_salary, availability_date, portfolio_urls, status, created_at, proposed_contract_type, proposed_rate, proposed_duration_days")
        .eq("job_post_id", id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      const ids = Array.from(new Set((data || []).map((a: any) => a.applicant_id)));
      const profileMap: Record<string, any> = {};
      if (ids.length) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("user_id, full_name, username, profile_picture_url, profession")
          .in("user_id", ids);
        (profs || []).forEach((p: any) => { profileMap[p.user_id] = p; });
      }
      return (data || []).map((a: any) => ({ ...a, applicant_profile: profileMap[a.applicant_id] }));
    },
    enabled: !!isOwner,
  });

  const updateAppStatus = useMutation({
    mutationFn: async ({ appId, status, applicantId }: { appId: string; status: string; applicantId: string }) => {
      const { error } = await supabase
        .from("job_post_applications")
        .update({ status })
        .eq("id", appId);
      if (error) throw error;
      // Notify applicant
      await supabase.from("notifications").insert({
        user_id: applicantId,
        type: "job_application_update",
        title: status === "accepted" ? "Application accepted 🎉" : status === "rejected" ? "Application update" : "Application update",
        message: `Your application for "${job?.title}" was ${status}.`,
        metadata: { job_id: id, status },
      });
    },
    onSuccess: () => {
      toast({ title: "Updated" });
      refetchApplications();
    },
    onError: (e: any) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  const applyMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Please log in to apply");

      if (!applicationData.cover_letter || !applicationData.resume_url) {
        throw new Error("Cover letter and resume are required");
      }

      const { error } = await supabase.from("job_post_applications").insert({
        job_post_id: id,
        applicant_id: user.id,
        cover_letter: applicationData.cover_letter,
        resume_url: applicationData.resume_url,
        expected_salary: applicationData.expected_salary ? parseFloat(applicationData.expected_salary) : null,
        availability_date: applicationData.availability_date || null,
        portfolio_urls: applicationData.portfolio_urls.filter((url) => url.trim() !== ""),
        proposed_contract_type: (job as any).contract_type || "fixed",
        proposed_rate: (job as any).is_negotiable
          ? (applicationData.proposed_rate ? parseFloat(applicationData.proposed_rate) : null)
          : (job.budget_max ?? job.budget_min ?? null),
        proposed_duration_days: applicationData.proposed_duration_days ? parseInt(applicationData.proposed_duration_days) : null,
      } as any);
      if (error) throw error;


      // Notify job poster
      if (job?.user_id) {
        await supabase.from("notifications").insert({
          user_id: job.user_id,
          type: "job_application",
          title: "New job application 📩",
          message: `Someone applied to your job "${job.title}".`,
          metadata: { job_id: id, action_url: `/jobs/${id}` },
        });
      }
    },
    onSuccess: () => {
      toast({
        title: "Application submitted!",
        description: "The employer will review your application",
      });
      queryClient.invalidateQueries({ queryKey: ["has-applied", id] });
      setApplyOpen(false);
      setApplicationData({
        cover_letter: "",
        resume_url: "",
        expected_salary: "",
        availability_date: "",
        portfolio_urls: [],
        proposed_contract_type: "fixed",
        proposed_rate: "",
        proposed_duration_days: "",
      });

    },
    onError: (error: any) => {
      toast({
        title: "Application failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const downloadApplicationPDF = (app: any) => {
    const doc = new jsPDF();
    const margin = 14;
    let y = 20;
    const wrap = (text: string, maxWidth = 180) => doc.splitTextToSize(text || '', maxWidth);
    doc.setFontSize(16);
    doc.text(`Job Application: ${job?.title || ''}`, margin, y); y += 8;
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Company: ${job?.company_name || '—'}`, margin, y); y += 6;
    doc.text(`Downloaded: ${format(new Date(), 'PPpp')}`, margin, y); y += 10;
    doc.setTextColor(0);
    doc.setFontSize(13);
    doc.text('Applicant', margin, y); y += 6;
    doc.setFontSize(11);
    doc.text(`Name: ${app.applicant_profile?.full_name?.trim() || app.applicant_profile?.username?.trim() || 'NaijaLancers Member'}`, margin, y); y += 6;
    if (app.applicant_profile?.profession) { doc.text(`Profession: ${app.applicant_profile.profession}`, margin, y); y += 6; }
    doc.text(`Applied: ${format(new Date(app.created_at), 'PPp')}`, margin, y); y += 6;
    doc.text(`Status: ${app.status}`, margin, y); y += 8;

    doc.setFontSize(13); doc.text('Cover Letter', margin, y); y += 6;
    doc.setFontSize(11);
    const cl = wrap(app.cover_letter || '—');
    cl.forEach((line: string) => {
      if (y > 280) { doc.addPage(); y = 20; }
      doc.text(line, margin, y); y += 6;
    });
    y += 4;
    doc.setFontSize(13); doc.text('Details', margin, y); y += 6;
    doc.setFontSize(11);
    if (app.expected_salary) { doc.text(`Expected Salary: NGN ${Number(app.expected_salary).toLocaleString()}`, margin, y); y += 6; }
    if (app.availability_date) { doc.text(`Available From: ${format(new Date(app.availability_date), 'PP')}`, margin, y); y += 6; }
    if (app.resume_url) { doc.text(`Resume: ${app.resume_url}`, margin, y); y += 6; }
    if (app.portfolio_urls?.length) {
      doc.text('Portfolio:', margin, y); y += 6;
      app.portfolio_urls.forEach((u: string) => {
        if (y > 280) { doc.addPage(); y = 20; }
        doc.text(`• ${u}`, margin + 4, y); y += 6;
      });
    }
    const safeName = (app.applicant_profile?.full_name?.trim() || app.applicant_profile?.username?.trim() || 'naijalancers_member').replace(/[^a-z0-9]+/gi, '_');
    doc.save(`application_${safeName}.pdf`);
  };

  if (isLoading) return <div className="container mx-auto px-4 py-8">Loading...</div>;
  if (!job) return <div className="container mx-auto px-4 py-8">Job not found</div>;

  const daysLeft = job.application_deadline
    ? Math.max(0, Math.ceil((new Date(job.application_deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : null;

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <Button onClick={() => navigate("/jobs")} variant="ghost" className="mb-6">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Jobs
        </Button>

        <div className="grid md:grid-cols-3 gap-8">
          <div className="md:col-span-2 space-y-6">
            <div>
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h1 className="text-3xl font-bold mb-2">{job.title}</h1>
                  <p className="text-xl text-muted-foreground mb-4">{job.company_name}</p>
                  <div className="flex items-center gap-2">
                    {job.is_remote && <Badge variant="secondary">Remote</Badge>}
                    {job.experience_level && <Badge variant="outline">{job.experience_level}</Badge>}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 mb-6 text-muted-foreground">
                {job.location && (
                  <div className="flex items-center gap-2">
                    <MapPin className="w-5 h-5" />
                    <span>{job.location}</span>
                  </div>
                )}
                {(job.budget_min != null || job.budget_max != null) && (
                  <JobBudgetDisplay min={job.budget_min} max={job.budget_max} className="text-base" />
                )}
                {job.application_deadline && (
                  <div className="flex items-center gap-2">
                    <Clock className="w-5 h-5" />
                    <span>Deadline: {format(new Date(job.application_deadline), "PPP")}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  <span>{job.applications_count || 0} applicants</span>
                </div>
              </div>

              <Card className="p-6 mb-6">
                <h2 className="text-xl font-semibold mb-3">Job Description</h2>
                <p className="whitespace-pre-wrap">{job.description}</p>
              </Card>

              {job.requirements && Array.isArray(job.requirements) && job.requirements.length > 0 && (
                <Card className="p-6 mb-6">
                  <h2 className="text-xl font-semibold mb-3">Requirements</h2>
                  <ul className="list-disc list-inside space-y-2">
                    {job.requirements.map((req: string, index: number) => (
                      <li key={index}>{req}</li>
                    ))}
                  </ul>
                </Card>
              )}

              {job.responsibilities && Array.isArray(job.responsibilities) && job.responsibilities.length > 0 && (
                <Card className="p-6 mb-6">
                  <h2 className="text-xl font-semibold mb-3">Responsibilities</h2>
                  <ul className="list-disc list-inside space-y-2">
                    {job.responsibilities.map((resp: string, index: number) => (
                      <li key={index}>{resp}</li>
                    ))}
                  </ul>
                </Card>
              )}

              {job.benefits && Array.isArray(job.benefits) && job.benefits.length > 0 && (
                <Card className="p-6 mb-6">
                  <h2 className="text-xl font-semibold mb-3">Benefits</h2>
                  <ul className="list-disc list-inside space-y-2">
                    {job.benefits.map((benefit: any, index: number) => (
                      <li key={index}>
                        <strong>{benefit.title}:</strong> {benefit.description}
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              {job.application_instructions && (
                <Card className="p-6 mb-6 bg-primary/5">
                  <h2 className="text-xl font-semibold mb-3">How to Apply</h2>
                  <p className="whitespace-pre-wrap">{job.application_instructions}</p>
                </Card>
              )}

              {isOwner && (
                <Card className="p-6 mb-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-semibold flex items-center gap-2">
                      <Users className="w-5 h-5" />
                      Applications ({applications?.length || 0})
                    </h2>
                  </div>
                  {!applications || applications.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-6 text-center">
                      No applications yet. Share your job link to attract candidates.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {applications.map((app: any) => (
                        <div key={app.id} className="border rounded-lg p-4">
                          <div className="flex items-start gap-3 mb-3">
                            <Avatar className="h-10 w-10">
                              <AvatarImage src={app.applicant_profile?.profile_picture_url} />
                              <AvatarFallback>{(app.applicant_profile?.full_name?.trim() || app.applicant_profile?.username?.trim() || "N")[0]}</AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <button
                                  onClick={() => navigate(`/expert/${app.applicant_id}`)}
                                  className="font-semibold hover:text-primary text-left"
                                >
                                  {app.applicant_profile?.full_name?.trim() || app.applicant_profile?.username?.trim() || "NaijaLancers Member"}
                                </button>
                                <Badge variant={app.status === "accepted" ? "default" : app.status === "rejected" ? "destructive" : "secondary"}>
                                  {app.status}
                                </Badge>
                              </div>
                              {app.applicant_profile?.profession && (
                                <p className="text-xs text-muted-foreground">{app.applicant_profile.profession}</p>
                              )}
                              <p className="text-xs text-muted-foreground">
                                Applied {formatDistanceToNow(new Date(app.created_at), { addSuffix: true })}
                              </p>
                            </div>
                          </div>
                          {app.cover_letter && (
                            <p className="text-sm mb-3 whitespace-pre-wrap line-clamp-4">{app.cover_letter}</p>
                          )}
                          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground mb-3">
                            {app.proposed_contract_type && (
                              <Badge variant="outline" className="capitalize text-[10px]">
                                {app.proposed_contract_type}
                                {app.proposed_rate ? ` · ₦${Number(app.proposed_rate).toLocaleString()}${app.proposed_contract_type === 'hourly' ? '/hr' : ''}` : ''}
                                {app.proposed_duration_days ? ` · ${app.proposed_duration_days}d` : ''}
                              </Badge>
                            )}
                            {app.expected_salary && <span>Expected: ₦{Number(app.expected_salary).toLocaleString()}</span>}
                            {app.availability_date && <span>Available: {format(new Date(app.availability_date), "PP")}</span>}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {app.resume_url && (
                              <Button size="sm" variant="outline" onClick={() => window.open(app.resume_url, "_blank")}>
                                <FileText className="w-3 h-3 mr-1" /> Resume
                              </Button>
                            )}
                            <Button size="sm" variant="outline" onClick={() => downloadApplicationPDF(app)}>
                              <Download className="w-3 h-3 mr-1" /> Download PDF
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => navigate(`/chat/${app.applicant_id}`)}>
                              <MessageCircle className="w-3 h-3 mr-1" /> Message
                            </Button>
                            {!["hired", "offer_sent", "rejected"].includes(app.status) && (
                              <Button size="sm" onClick={() => setHireApplicant(app)}>
                                <Briefcase className="w-3 h-3 mr-1" /> Send hire offer
                              </Button>
                            )}
                            {!["accepted", "hired", "offer_sent"].includes(app.status) && (
                              <Button size="sm" onClick={() => updateAppStatus.mutate({ appId: app.id, status: "accepted", applicantId: app.applicant_id })}>
                                <CheckCircle className="w-3 h-3 mr-1" /> Accept
                              </Button>
                            )}
                            {!["rejected", "hired", "offer_sent"].includes(app.status) && (
                              <Button size="sm" variant="ghost" onClick={() => updateAppStatus.mutate({ appId: app.id, status: "rejected", applicantId: app.applicant_id })}>
                                <XCircle className="w-3 h-3 mr-1" /> Reject
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              )}
            </div>
          </div>


          <div className="space-y-6">
            <Card className="p-6 sticky top-6">
              <div className="space-y-4">
                {isOwner ? (
                  <div className="space-y-3">
                    <div className="text-center p-4 bg-primary/5 rounded-lg">
                      <p className="font-semibold mb-1">Your Job Post</p>
                      <p className="text-xs text-muted-foreground">{applications?.length || 0} application(s) received</p>
                    </div>
                    {(job as any).boost_expires_at && new Date((job as any).boost_expires_at) > new Date() && (
                      <Badge variant="secondary" className="w-full justify-center py-2">Promoted until {format(new Date((job as any).boost_expires_at), "PPP")}</Badge>
                    )}
                    {job.status === "open" && job.moderation_status === "approved" ? (
                      <Button className="w-full" onClick={() => setJobBoostOpen(true)}><Rocket className="mr-2 h-4 w-4" />Promote this job</Button>
                    ) : (
                      <p className="text-xs text-muted-foreground text-center">Only open, moderation-approved job posts can be promoted.</p>
                    )}
                    <p className="text-xs text-muted-foreground text-center">Your wallet is charged only after you confirm the amount and duration.</p>
                  </div>
                ) : hasApplied ? (
                  <div className="text-center p-4 bg-muted rounded-lg">
                    <p className="font-semibold mb-2">Application Status</p>
                    <Badge variant={hasApplied.status === "accepted" ? "default" : "secondary"}>
                      {hasApplied.status}
                    </Badge>
                  </div>
                ) : isApplicationClosed ? (
                  <div className="text-center p-4 bg-muted rounded-lg">
                    <p className="font-semibold mb-1">Applications are closed</p>
                    <p className="text-xs text-muted-foreground">
                      {isDeadlinePassed ? "The application deadline has passed." : "This job is not currently accepting applications."}
                    </p>
                  </div>
                ) : (job as any).external_url ? (
                  <Button asChild className="w-full" size="lg">
                    <a href={(job as any).external_url} target="_blank" rel="noopener noreferrer">Apply on company site</a>
                  </Button>
                ) : (
                  <Button onClick={() => setApplyOpen(true)} className="w-full" size="lg">
                    Apply Now
                  </Button>
                )}

                <Separator />

                <div className="space-y-3 text-sm">
                  <h3 className="font-semibold">Job Details</h3>
                  {job.job_type && (
                    <div className="flex items-center gap-2">
                      <Briefcase className="w-4 h-4" />
                      <span>{job.job_type}</span>
                    </div>
                  )}
                  {job.company_size && (
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4" />
                      <span>{job.company_size} employees</span>
                    </div>
                  )}
                  {job.industry && (
                    <div className="flex items-center gap-2">
                      <Briefcase className="w-4 h-4" />
                      <span>{job.industry}</span>
                    </div>
                  )}
                  {job.company_website && (
                    <Button
                      onClick={() => window.open(job.company_website, "_blank")}
                      variant="outline"
                      size="sm"
                      className="w-full"
                    >
                      <ExternalLink className="w-4 h-4 mr-2" />
                      Company Website
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>

      {hireApplicant && (
        <HireContractDialog
          key={hireApplicant.id}
          open={!!hireApplicant}
          onOpenChange={(open) => { if (!open) setHireApplicant(null); }}
          expertId={hireApplicant.applicant_id}
          expertName={hireApplicant.applicant_profile?.full_name?.trim() || hireApplicant.applicant_profile?.username?.trim() || "NaijaLancers Member"}
          jobPostId={job.id}
          jobApplicationId={hireApplicant.id}
          initialTitle={job.title}
          initialTotal={Number(hireApplicant.proposed_rate || job.budget_max || job.budget_min || 0)}
        />
      )}

      <Dialog open={jobBoostOpen} onOpenChange={setJobBoostOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Promote “{job.title}”</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/40 p-3 space-y-1">
              <p className="text-sm font-medium">More visibility in job discovery</p>
              <p className="text-xs text-muted-foreground">Active paid boosts receive ranking priority in the NaijaLancers job list. Priority ends automatically when the selected duration expires.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="job-boost-amount">Boost amount (NGN)</Label>
              <Input id="job-boost-amount" type="number" min="200" max="1000000" step="0.01" value={jobBoostAmount} onChange={(event) => setJobBoostAmount(event.target.value)} />
              <p className="text-xs text-muted-foreground">Minimum ₦200. Maximum ₦1,000,000.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="job-boost-duration">Promotion duration</Label>
              <select id="job-boost-duration" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={jobBoostDuration} onChange={(event) => setJobBoostDuration(event.target.value)}>
                <option value="1">1 day</option>
                <option value="7">7 days</option>
                <option value="30">30 days</option>
              </select>
            </div>
            <div className="rounded-lg border p-3 flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">Total wallet charge</span>
              <span className="text-lg font-bold">₦{(Number(jobBoostAmount) || 0).toLocaleString("en-NG")}</span>
            </div>
            <Button className="w-full" onClick={handleJobBoost} disabled={jobBoosting}>
              {jobBoosting ? "Processing..." : `Confirm and pay ₦${(Number(jobBoostAmount) || 0).toLocaleString("en-NG")}`}
            </Button>
            <p className="text-xs text-muted-foreground text-center">The server checks your wallet balance and job ownership before charging. Rejected requests do not deduct money.</p>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Apply for {job.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-md border bg-muted/40 p-3 space-y-1">
              <p className="text-sm font-medium">Client's payment arrangement</p>
              <Badge variant="outline" className="capitalize">{(job as any).contract_type || "fixed"}</Badge>
              {job.budget_min != null || job.budget_max != null ? <p className="text-sm text-muted-foreground">Client budget: ₦{Number(job.budget_min ?? job.budget_max).toLocaleString()}{job.budget_min != null && job.budget_max != null && job.budget_min !== job.budget_max ? ` – ₦${Number(job.budget_max).toLocaleString()}` : ""}{(job as any).contract_type === "hourly" ? " per hour" : ""}</p> : <p className="text-sm text-muted-foreground">The client has not specified a budget.</p>}
              <p className="text-xs text-muted-foreground">{(job as any).is_negotiable ? "The client allows budget negotiation." : "The client has set a non-negotiable budget."}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(job as any).is_negotiable && <div>
                <Label>Proposed {(job as any).contract_type === "hourly" ? "hourly rate (₦/hr)" : "rate (₦)"}</Label>
                <Input type="number" min="0" value={applicationData.proposed_rate} onChange={(e) => setApplicationData({ ...applicationData, proposed_rate: e.target.value })} placeholder="Enter your proposed amount" />
              </div>}
              <div>
                <Label>Duration (days)</Label>
                <Input
                  type="number"
                  value={applicationData.proposed_duration_days}
                  onChange={(e) => setApplicationData({ ...applicationData, proposed_duration_days: e.target.value })}
                  placeholder="e.g. 14"
                />
              </div>
            </div>
            <div>
              <Label>Cover Letter *</Label>

              <Textarea
                value={applicationData.cover_letter}
                onChange={(e) => setApplicationData({ ...applicationData, cover_letter: e.target.value })}
                placeholder="Tell us why you're a great fit for this role..."
                rows={6}
                required
              />
            </div>

            <div>
              <Label>Resume URL *</Label>
              <Input
                type="url"
                value={applicationData.resume_url}
                onChange={(e) => setApplicationData({ ...applicationData, resume_url: e.target.value })}
                placeholder="https://drive.google.com/..."
                required
              />
              <p className="text-xs text-muted-foreground mt-1">Upload your resume to Google Drive or Dropbox and paste the link</p>
            </div>

            <div>
              <Label>Expected Salary (₦NC)</Label>
              <Input
                type="number"
                value={applicationData.expected_salary}
                onChange={(e) => setApplicationData({ ...applicationData, expected_salary: e.target.value })}
                placeholder="e.g., 500000"
              />
            </div>

            <div>
              <Label>Availability Date</Label>
              <Input
                type="date"
                value={applicationData.availability_date}
                onChange={(e) => setApplicationData({ ...applicationData, availability_date: e.target.value })}
              />
            </div>

            <Button
              onClick={() => applyMutation.mutate()}
              disabled={applyMutation.isPending}
              className="w-full"
            >
              {applyMutation.isPending ? "Submitting..." : "Submit Application"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
