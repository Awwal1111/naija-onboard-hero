import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Star, Users, Clock, Award, CheckCircle, PlayCircle } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { formatNCDisplay } from "@/components/CurrencyDisplay";

export default function CourseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState("");

  const { data: course, isLoading } = useQuery({
    queryKey: ["course", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select(`
          id, user_id, title, description, price, thumbnail_url, enrollment_count,
          status, average_rating, review_count, duration_hours, level, course_category,
          prerequisites, target_audience, learning_objectives, curriculum,
          instructor_name, instructor_bio, instructor_credentials, lifetime_access,
          certificate_included, language, materials_included,
          profiles:user_id (full_name, profile_picture_url)
        `)
        .eq("id", id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: enrollment } = useQuery({
    queryKey: ["course-enrollment", id, user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase
        .from("course_enrollments")
        .select("id, amount, escrow_status, release_due_at, created_at")
        .eq("course_id", id)
        .eq("student_id", user.id)
        .maybeSingle();
      return data;
    },
    enabled: !!user,
  });

  const { data: lessonContent } = useQuery({
    queryKey: ["course-lessons", id, user?.id, enrollment?.id],
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("get_course_lesson_content", {
        p_course_id: id,
      });
      if (error) throw error;
      return data || [];
    },
    enabled: !!id && !!user,
  });

  const isEnrolled = !!enrollment && enrollment.escrow_status !== "refunded";


  const { data: progress } = useQuery({
    queryKey: ["course-progress", id],
    queryFn: async () => {
      if (!user || !isEnrolled) return null;
      const { data } = await supabase
        .from("course_progress")
        .select("*")
        .eq("course_id", id)
        .eq("student_id", user.id)
        .single();
      return data;
    },
    enabled: !!user && !!isEnrolled,
  });

  const { data: reviews } = useQuery({
    queryKey: ["course-reviews", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("course_reviews")
        .select(`
          *,
          profiles:student_id (full_name, profile_picture_url)
        `)
        .eq("course_id", id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const enrollMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Please log in to enroll");
      const { error } = await supabase.rpc("enroll_in_course", { p_course_id: id });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast({
        title: "Enrollment successful",
        description: "Your payment is held in escrow for 7 days. Start learning below.",
      });
      queryClient.invalidateQueries({ queryKey: ["course-enrollment", id] });\n      queryClient.invalidateQueries({ queryKey: ["course-lessons", id] });
      queryClient.invalidateQueries({ queryKey: ["course", id] });
      setEnrollOpen(false);
      setTimeout(() => document.getElementById("lessons")?.scrollIntoView({ behavior: "smooth" }), 300);
    },
    onError: (error: any) => {
      toast({
        title: "Enrollment failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async () => {
      if (!id || !user || !isEnrolled) throw new Error("Purchase this course before reviewing it");
      const { error } = await supabase.from("course_reviews").insert({
        course_id: id,
        student_id: user.id,
        rating: reviewRating,
        review_text: reviewText.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Review submitted", description: "Thank you for sharing your course experience." });
      setReviewText("");
      setReviewRating(5);
      queryClient.invalidateQueries({ queryKey: ["course-reviews", id] });
      queryClient.invalidateQueries({ queryKey: ["course", id] });
    },
    onError: (error: any) => toast({
      title: "Could not submit review",
      description: error.message,
      variant: "destructive",
    }),
  });

  const refundMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("refund_course_enrollment", {
        p_enrollment_id: enrollment?.id,
        p_reason: "Student requested refund during escrow window",
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast({ title: "Refunded", description: "Your NC has been returned to your wallet." });
      queryClient.invalidateQueries({ queryKey: ["course-enrollment", id] });
      queryClient.invalidateQueries({ queryKey: ["course", id] });
    },
    onError: (error: any) =>
      toast({ title: "Refund failed", description: error.message, variant: "destructive" }),
  });

  const lessons: any[] = (lessonContent || []).map((row: any) => ({
    ...(typeof row.lesson_data === "object" && row.lesson_data !== null
      ? row.lesson_data
      : { url: row.lesson_data }),
    is_preview: row.is_preview,
    lesson_index: row.lesson_index,
  }));
  const canRefund = enrollment?.escrow_status === "held" && (progress?.progress_percentage ?? 0) <= 25;

  const toEmbed = (url: string) => {
    const yt = url?.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);
    return yt ? `https://www.youtube.com/embed/${yt[1]}` : null;
  };

  if (isLoading) return <div className="container mx-auto px-4 py-8">Loading...</div>;
  if (!course) return <div className="container mx-auto px-4 py-8">Course not found</div>;


  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <Button onClick={() => navigate("/courses")} variant="ghost" className="mb-6">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Courses
        </Button>

        <div className="grid md:grid-cols-3 gap-8">
          <div className="md:col-span-2 space-y-6">
            {course.thumbnail_url && (
              <img src={course.thumbnail_url} alt={course.title} className="w-full h-96 object-cover rounded-lg" />
            )}

            <div>
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h1 className="text-3xl font-bold mb-2">{course.title}</h1>
                  <p className="text-xl text-muted-foreground mb-4">{course.description}</p>
                  <div className="flex items-center gap-2">
                    {course.course_category && <Badge variant="outline">{course.course_category}</Badge>}
                    {course.level && <Badge variant="secondary">{course.level}</Badge>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4 mb-6">
                {course.average_rating > 0 && (
                  <div className="flex items-center gap-1">
                    <Star className="w-5 h-5 fill-yellow-400 text-yellow-400" />
                    <span className="font-semibold">{course.average_rating}</span>
                    <span className="text-muted-foreground">({course.review_count} reviews)</span>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <Users className="w-5 h-5" />
                  <span>{course.enrollment_count || 0} students</span>
                </div>
                {course.duration_hours && (
                  <div className="flex items-center gap-1">
                    <Clock className="w-5 h-5" />
                    <span>{course.duration_hours} hours</span>
                  </div>
                )}
              </div>

              {isEnrolled && progress && (
                <Card className="p-4 mb-6 bg-primary/5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">Your Progress</span>
                      <span className="text-sm">{progress.progress_percentage}%</span>
                    </div>
                    <Progress value={progress.progress_percentage} />
                  </div>
                </Card>
              )}

              <div id="lessons" className="mb-6 scroll-mt-20">
                  <h2 className="text-xl font-semibold mb-3">{isEnrolled || course.user_id === user?.id ? "Course Content" : "Course Lessons"}</h2>
                  {lessons.length === 0 ? (
                    <Card className="p-4 text-sm text-muted-foreground">
                      {isEnrolled || course.user_id === user?.id
                        ? "The instructor has not uploaded lesson content yet."
                        : "Enroll in this course to unlock the lesson videos and course materials."}
                    </Card>
                  ) : (
                    <div className="space-y-4">
                      {lessons.map((lesson: any, index: number) => {
                        const url = typeof lesson === "string" ? lesson : lesson?.url || lesson?.video_url || "";
                        const title = typeof lesson === "string" ? `Lesson ${index + 1}` : lesson?.title || `Lesson ${index + 1}`;
                        const embed = toEmbed(url);
                        return (
                          <Card key={index} className="p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <PlayCircle className="w-4 h-4 text-primary" />
                                <span className="font-medium">{title}</span>
                              </div>
                              {lesson.is_preview && <Badge variant="outline">Preview lesson</Badge>}
                            </div>
                            {embed ? (
                              <div className="aspect-video w-full overflow-hidden rounded-lg">
                                <iframe
                                  src={embed}
                                  title={title}
                                  className="w-full h-full"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
                                  allowFullScreen
                                />
                              </div>
                            ) : url ? (
                              <Button asChild variant="outline" size="sm">
                                <a href={url} target="_blank" rel="noopener noreferrer">Open lesson</a>
                              </Button>
                            ) : (
                              <p className="text-sm text-muted-foreground">Lesson link unavailable.</p>
                            )}
                          </Card>
                        );
                      })}
                    </div>
                  )}
                  {!isEnrolled && course.user_id !== user?.id && lessons.length > 0 && (
                    <Card className="p-4 mt-4 border-primary/30 bg-primary/5">
                      <p className="font-medium">You're viewing the available course preview.</p>
                      <p className="text-sm text-muted-foreground mt-1">Enroll to unlock the full course. Your payment is held in escrow for 7 days.</p>
                    </Card>
                  )}
                </div>


              <p className="text-lg mb-6">{course.description}</p>

              {course.learning_objectives && Array.isArray(course.learning_objectives) && course.learning_objectives.length > 0 && (
                <div className="mb-6">
                  <h2 className="text-xl font-semibold mb-3">What You'll Learn</h2>
                  <ul className="grid md:grid-cols-2 gap-2">
                    {course.learning_objectives.map((objective: string, index: number) => (
                      <li key={index} className="flex items-start gap-2">
                        <CheckCircle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                        <span>{objective}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {course.curriculum && Array.isArray(course.curriculum) && course.curriculum.length > 0 && (
                <div className="mb-6">
                  <h2 className="text-xl font-semibold mb-3">Course Curriculum</h2>
                  <div className="space-y-3">
                    {course.curriculum.map((section: any, index: number) => (
                      <Card key={index} className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <h3 className="font-semibold mb-1">{section.title}</h3>
                            <p className="text-sm text-muted-foreground">{section.description}</p>
                          </div>
                          {isEnrolled && section.duration && (
                            <span className="text-sm text-muted-foreground ml-4">{section.duration}</span>
                          )}
                        </div>
                      </Card>
                    ))}
                  </div>
                </div>
              )}

              {course.prerequisites && (
                <div className="mb-6">
                  <h2 className="text-xl font-semibold mb-3">Prerequisites</h2>
                  <p>{course.prerequisites}</p>
                </div>
              )}

              {course.target_audience && (
                <div className="mb-6">
                  <h2 className="text-xl font-semibold mb-3">Who This Course Is For</h2>
                  <p>{course.target_audience}</p>
                </div>
              )}

              {course.instructor_name && (
                <div className="mb-6">
                  <h2 className="text-xl font-semibold mb-3">About the Instructor</h2>
                  <Card className="p-4">
                    <p className="font-semibold mb-2">{course.instructor_name}</p>
                    {course.instructor_credentials && <p className="text-sm mb-2">{course.instructor_credentials}</p>}
                    {course.instructor_bio && <p className="text-sm text-muted-foreground">{course.instructor_bio}</p>}
                  </Card>
                </div>
              )}

              {reviews && reviews.length > 0 && (
                <div className="mb-6">
                  <h2 className="text-xl font-semibold mb-3">Student Reviews</h2>
                  <div className="space-y-4">
                    {reviews.map((review: any) => (
                      <Card key={review.id} className="p-4">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            {review.profiles?.profile_picture_url && (
                              <img
                                src={review.profiles.profile_picture_url}
                                alt=""
                                className="w-8 h-8 rounded-full"
                              />
                            )}
                            <span className="font-semibold">{review.profiles?.full_name}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                            <span>{review.rating}</span>
                          </div>
                        </div>
                        <p className="text-sm">{review.review_text}</p>
                      </Card>
                    ))}
                  </div>
                </div>
              )}

              {isEnrolled && !reviews?.some((review: any) => review.student_id === user?.id) && (
                <Card className="p-4 mb-6">
                  <h2 className="font-semibold mb-3">Review this course</h2>
                  <div className="space-y-3">
                    <label className="text-sm font-medium" htmlFor="course-review-rating">Your rating</label>
                    <select
                      id="course-review-rating"
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      value={reviewRating}
                      onChange={(event) => setReviewRating(Number(event.target.value))}
                    >
                      {[5, 4, 3, 2, 1].map((rating) => (
                        <option key={rating} value={rating}>{rating} star{rating === 1 ? "" : "s"}</option>
                      ))}
                    </select>
                    <textarea
                      className="w-full min-h-24 rounded-md border bg-background px-3 py-2 text-sm"
                      placeholder="What did you learn? Was the course as advertised?"
                      value={reviewText}
                      maxLength={2000}
                      onChange={(event) => setReviewText(event.target.value)}
                    />
                    <Button
                      onClick={() => reviewMutation.mutate()}
                      disabled={reviewMutation.isPending}
                    >
                      {reviewMutation.isPending ? "Submitting..." : "Submit verified review"}
                    </Button>
                  </div>
                </Card>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <Card className="p-6 sticky top-6">
              <div className="space-y-4">
                {course.is_demo && (
                  <Badge variant="outline" className="w-full justify-center bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-500/50">
                    DEMO COURSE - NOT PURCHASABLE
                  </Badge>
                )}
                <div className="text-3xl font-bold">{course.price?.toLocaleString()} NC</div>

                {isEnrolled ? (
                  <>
                    <Button
                      className="w-full"
                      size="lg"
                      onClick={() => document.getElementById("lessons")?.scrollIntoView({ behavior: "smooth" })}
                    >
                      <PlayCircle className="w-4 h-4 mr-2" />
                      Continue Learning
                    </Button>
                    {enrollment?.escrow_status === "held" && (
                      <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs space-y-2">
                        <p className="font-medium">Payment protected by escrow</p>
                        <p className="text-muted-foreground">
                          {formatNCDisplay(Number(enrollment.amount || 0))} is held until{" "}
                          {enrollment.release_due_at
                            ? new Date(enrollment.release_due_at).toLocaleDateString()
                            : "7 days after purchase"}
                          . If the course is not what was promised, get your money back.
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full"
                          disabled={!canRefund || refundMutation.isPending}
                          onClick={() => refundMutation.mutate()}
                        >
                          {refundMutation.isPending ? "Processing..." : "Request refund"}
                        </Button>
                        {!canRefund && (
                          <p className="text-muted-foreground">
                            Refunds are unavailable once you pass 25% of the course.
                          </p>
                        )}
                      </div>
                    )}
                  </>
                ) : course.is_demo ? (
                  <Button className="w-full" size="lg" variant="outline" disabled>
                    Demo Course - Not Purchasable
                  </Button>
                ) : (
                  <>
                    <Button onClick={() => setEnrollOpen(true)} className="w-full" size="lg">
                      Enroll Now
                    </Button>
                    <p className="text-xs text-muted-foreground text-center">
                      Escrow protected · 7-day money-back window
                    </p>
                  </>
                )}


                <Separator />

                <div className="space-y-2 text-sm">
                  <h3 className="font-semibold">This course includes:</h3>
                  {course.lifetime_access && (
                    <div className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4" />
                      <span>Lifetime access</span>
                    </div>
                  )}
                  {course.certificate_included && (
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4" />
                      <span>Certificate of completion</span>
                    </div>
                  )}
                  {course.duration_hours && (
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4" />
                      <span>{course.duration_hours} hours of content</span>
                    </div>
                  )}
                  {course.language && (
                    <div className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4" />
                      <span>Language: {course.language}</span>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>

      <Dialog open={enrollOpen} onOpenChange={setEnrollOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Enrollment</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p>You are about to enroll in:</p>
            <div className="p-4 bg-muted rounded-lg">
              <p className="font-semibold">{course.title}</p>
              <p className="text-2xl font-bold mt-2">{course.price?.toLocaleString()} NC</p>
            </div>
            <p className="text-sm text-muted-foreground">
              This amount leaves your wallet and is held in escrow for 7 days. The instructor is paid only after
              that window; you can request a full refund before then if the course does not deliver.
            </p>

            <Button
              onClick={() => enrollMutation.mutate()}
              disabled={enrollMutation.isPending}
              className="w-full"
            >
              {enrollMutation.isPending ? "Processing..." : "Confirm Enrollment"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
