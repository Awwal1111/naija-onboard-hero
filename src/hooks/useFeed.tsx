import { useState, useEffect } from 'react'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/use-toast'

export interface Post {
  id: string
  user_id: string
  content_type: string
  title?: string
  content: string
  media_urls?: string[]
  metadata?: any
  likes_count: number
  comments_count: number
  shares_count: number
  views_count: number
  status: string
  created_at: string
  updated_at: string
  profiles?: {
    full_name: string
    profession: string
    profile_picture_url?: string
    is_expert?: boolean
  } | null
  user_liked?: boolean
  user_saved?: boolean
}

export interface Story {
  id: string
  user_id: string
  media_url: string | null
  media_type: string
  content?: string
  background_color?: string
  expires_at: string
  views_count: number
  created_at: string
  profiles?: {
    full_name: string
    profile_picture_url?: string
  } | null
  user_viewed?: boolean
}

export const useFeed = () => {
  const { user } = useAuth()
  const { toast } = useToast()
  const [posts, setPosts] = useState<Post[]>([])
  const [stories, setStories] = useState<Story[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return

    fetchFeedData()
    const cleanupRealtime = setupRealtimeSubscriptions()

    return cleanupRealtime
  }, [user?.id])

  const fetchFeedData = async () => {
    try {
      await Promise.all([fetchPosts(), fetchStories()])
    } catch (error) {
      console.error('Error fetching feed data:', error)
      toast({
        title: "Error",
        description: "Failed to load feed",
        variant: "destructive"
      })
    } finally {
      setLoading(false)
    }
  }

  const fetchPosts = async () => {
    try {
      // Optimized single query with joins
      const { data: postsData, error } = await supabase
        .from('posts')
        .select(`
          *,
          profiles:user_id (
            user_id,
            full_name,
            username,
            profession,
            profile_picture_url,
            is_expert
          ),
          post_likes!left (
            user_id
          ),
          saved_posts!left (
            user_id
          )
        `)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(20)

      if (error) throw error

      if (!postsData) {
        setPosts([])
        return
      }

      // Efficiently check user interactions
      const enrichedPosts: Post[] = postsData.map(post => ({
        ...post,
        profiles: post.profiles || null,
        user_liked: post.post_likes?.some((like: any) => like.user_id === user?.id) || false,
        user_saved: post.saved_posts?.some((save: any) => save.user_id === user?.id) || false
      }))

      setPosts(enrichedPosts)
    } catch (error) {
      console.error('Error fetching posts:', error)
      setPosts([])
    }
  }

  const fetchStories = async () => {
    try {
      const now = new Date().toISOString()
      const { data: storiesData, error } = await supabase
        .from('stories')
        .select('id, user_id, media_url, media_type, content, created_at, expires_at, views_count, background_color, privacy_setting')
        .gt('expires_at', now)
        .order('created_at', { ascending: false })
        .limit(30)

      if (error) {
        console.error('Error fetching stories:', error)
        setStories([])
        return
      }

      if (!storiesData || storiesData.length === 0) {
        setStories([])
        return
      }

      // Get unique user IDs
      const userIds = [...new Set(storiesData.map(story => story.user_id))]
      
      // Fetch profiles for all users
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name, username, profile_picture_url')
        .in('user_id', userIds)

      const profilesMap = new Map(profiles?.map(p => [p.user_id, p]) || [])

      // Check which stories the user has viewed
      let viewedStoryIds = new Set<string>()
      if (user) {
        const { data: userViews } = await supabase
          .from('story_views')
          .select('story_id')
          .eq('user_id', user.id)
          .in('story_id', storiesData.map(s => s.id))

        viewedStoryIds = new Set(userViews?.map(view => view.story_id) || [])
      }

      const enrichedStories: Story[] = storiesData.map(story => ({
        ...story,
        profiles: profilesMap.get(story.user_id) || null,
        user_viewed: viewedStoryIds.has(story.id)
      }))

      setStories(enrichedStories)
    } catch (error) {
      console.error('Error fetching stories:', error)
      setStories([])
    }
  }

  const setupRealtimeSubscriptions = () => {
    const postsChannel = supabase
      .channel('posts-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'posts'
        },
        () => fetchPosts()
      )
      .subscribe()

    const storiesChannel = supabase
      .channel('stories-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'stories'
        },
        () => fetchStories()
      )
      .subscribe()

    return () => {
      supabase.removeChannel(postsChannel)
      supabase.removeChannel(storiesChannel)
    }
  }

  const createPost = async (content: string, contentType: string = 'status', title?: string, mediaUrls?: string[]) => {
    if (!user) return { error: 'User not authenticated' }

    try {
      const { error } = await supabase
        .from('posts')
        .insert({
          user_id: user.id,
          content,
          content_type: contentType,
          title,
          media_urls: mediaUrls
        })

      if (error) throw error

      toast({
        title: "Post created",
        description: "Your post has been shared successfully"
      })

      return { success: true }
    } catch (error: any) {
      const raw = error?.message || "Failed to create post"
      const isLimit = raw.includes('2 posts per 24 hours')
      toast({
        title: isLimit ? "Daily post limit reached" : "Error",
        description: isLimit
          ? "Free accounts can share 2 posts a day. Upgrade to Premium to post as much as you like."
          : raw,
        variant: "destructive"
      })
      return { error: raw }
    }
  }

  const createStory = async (mediaUrl: string, mediaType: string, content?: string) => {
    if (!user) {
      toast({
        title: "Error",
        description: "You must be logged in to create a story",
        variant: "destructive"
      })
      return { error: 'User not authenticated' }
    }

    try {
      // Calculate expiry time (24 hours from now)
      const expiresAt = new Date()
      expiresAt.setHours(expiresAt.getHours() + 24)

      const { error } = await supabase
        .from('stories')
        .insert({
          user_id: user.id,
          media_url: mediaUrl,
          media_type: mediaType,
          content: content || '',
          expires_at: expiresAt.toISOString()
        })

      if (error) {
        console.error('Story creation error:', error)
        throw error
      }

      // Refresh stories immediately
      await fetchStories()

      toast({
        title: "Story created",
        description: "Your story has been shared successfully"
      })

      return { success: true }
    } catch (error: any) {
      console.error('Error creating story:', error)
      toast({
        title: "Error",
        description: error.message || "Failed to create story. Please try again.",
        variant: "destructive"
      })
      return { error: error.message }
    }
  }

  const toggleLike = async (postId: string) => {
    if (!user) return

    const post = posts.find(p => p.id === postId)
    if (!post) return

    try {
      if (post.user_liked) {
        // Unlike
        await supabase
          .from('post_likes')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id)
      } else {
        // Like
        await supabase
          .from('post_likes')
          .insert({
            post_id: postId,
            user_id: user.id
          })
      }

      // Update local state optimistically
      setPosts(prev => prev.map(p => 
        p.id === postId 
          ? { 
              ...p, 
              user_liked: !p.user_liked,
              likes_count: p.user_liked ? p.likes_count - 1 : p.likes_count + 1
            }
          : p
      ))
    } catch (error) {
      console.error('Error toggling like:', error)
    }
  }

  const addComment = async (postId: string, content: string) => {
    if (!user) return { error: 'User not authenticated' }

    try {
      const { error } = await supabase
        .from('post_comments')
        .insert({
          post_id: postId,
          user_id: user.id,
          content
        })

      if (error) throw error

      toast({
        title: "Comment added",
        description: "Your comment has been posted"
      })

      return { success: true }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to add comment",
        variant: "destructive"
      })
      return { error: error.message }
    }
  }

  const viewStory = async (storyId: string) => {
    if (!user) return

    try {
      await supabase
        .from('story_views')
        .upsert({
          story_id: storyId,
          user_id: user.id
        })

      // Update local state
      setStories(prev => prev.map(s => 
        s.id === storyId 
          ? { ...s, user_viewed: true, views_count: s.views_count + (s.user_viewed ? 0 : 1) }
          : s
      ))
    } catch (error) {
      console.error('Error viewing story:', error)
    }
  }

  const savePost = async (postId: string) => {
    if (!user) return { error: 'User not authenticated' }

    const post = posts.find(p => p.id === postId)
    if (!post) return { error: 'Post not found' }

    try {
      if (post.user_saved) {
        // Unsave
        await supabase
          .from('saved_posts')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id)
      } else {
        // Save
        await supabase
          .from('saved_posts')
          .insert({
            post_id: postId,
            user_id: user.id
          })
      }

      // Optimistic update
      setPosts(prev => prev.map(p => 
        p.id === postId 
          ? { ...p, user_saved: !p.user_saved }
          : p
      ))

      toast({
        title: post.user_saved ? "Post unsaved" : "Post saved",
        description: post.user_saved ? "Removed from saved posts" : "Added to saved posts"
      })

      return { success: true }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to save post",
        variant: "destructive"
      })
      return { error: error.message }
    }
  }

  return {
    posts,
    stories,
    loading,
    createPost,
    createStory,
    toggleLike,
    addComment,
    viewStory,
    savePost,
    refreshFeed: fetchFeedData
  }
}