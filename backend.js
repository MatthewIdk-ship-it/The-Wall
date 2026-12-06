(() => {
  const config = window.THE_WALL_CONFIG || {};
  const library = window.supabase;
  const configured = Boolean(config.supabaseUrl && config.supabaseAnonKey && library?.createClient);
  const client = configured
    ? library.createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
    })
    : null;

  const requireClient = () => {
    if (!client) throw new Error("Supabase nu este configurat încă. Completează config.js și aplică supabase/schema.sql.");
    return client;
  };

  const normalizeHandle = (handle) => {
    const normalized = handle.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(normalized)) throw new Error("Invalid username");
    return normalized;
  };
  const removeOwnedVideo = async (api, userId, path) => {
    if (!path) return false;
    const [ownerId, fileName, ...extraPath] = path.split("/");
    if (ownerId !== userId || !fileName || !/^[a-zA-Z0-9._-]+$/.test(fileName) || fileName.includes("..") || extraPath.length) {
      console.warn("The post was deleted, but its video path was not a recognized owned storage object.");
      return true;
    }
    try {
      const { error } = await api.storage.from("post-videos").remove([path]);
      if (!error) return false;
      console.error("The post was deleted, but its video could not be removed.", error);
    } catch (error) {
      console.error("The post was deleted, but its video could not be removed.", error);
    }
    return true;
  };
  const getOwnedImagePath = (imageUrl, userId) => {
    const parsedUrl = new URL(imageUrl);
    const prefix = "/storage/v1/object/public/post-images/";
    if (parsedUrl.origin !== new URL(config.supabaseUrl).origin || !parsedUrl.pathname.startsWith(prefix)) return null;
    const encodedPath = parsedUrl.pathname.slice(prefix.length);
    const [ownerId, encodedFileName, ...extraPath] = encodedPath.split("/");
    if (ownerId !== userId || !encodedFileName || extraPath.length) return null;
    const fileName = decodeURIComponent(encodedFileName);
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName) || fileName.includes("..")) return null;
    return `${ownerId}/${fileName}`;
  };
  const messageMediaTypes = new Set([
    "video/mp4", "video/webm", "video/quicktime",
    "audio/webm", "audio/ogg", "audio/wav", "audio/mpeg", "audio/mp4", "audio/aac"
  ]);
  const signMessageMedia = async (api, messages) => Promise.all(messages.map(async (message) => {
    if (!message.media_path) return message;
    const { data, error } = await api.storage.from("message-media").createSignedUrl(message.media_path, 3600);
    if (error) throw error;
    return { ...message, media_url: data.signedUrl };
  }));
  const sendStoredMessageMedia = async (api, { table, key, conversationId, senderId, body, file, scope }) => {
    const message = String(body || "").trim();
    if (!message && !file) throw new Error("Write a message or attach a video or voice recording.");
    if (message.length > 4000) throw new Error("Messages must be 4000 characters or fewer.");
    if (!file) {
      const { error } = await api.from(table).insert({
        [key]: conversationId,
        sender_id: senderId,
        body: message
      });
      if (error) throw error;
      return;
    }

    const mimeType = String(file.type || "").split(";")[0].toLowerCase();
    const mediaType = mimeType.startsWith("video/") ? "video" : mimeType.startsWith("audio/") ? "audio" : null;
    if (!mediaType || !messageMediaTypes.has(mimeType)) throw new Error("Choose an MP4, WebM, or MOV video, or a supported audio file.");
    if (file.size <= 0 || file.size > 50 * 1024 * 1024) throw new Error("Media files must be 50 MB or smaller.");

    const mediaPath = `${scope}/${conversationId}/${senderId}/${window.crypto.randomUUID()}`;
    const { error: uploadError } = await api.storage.from("message-media").upload(mediaPath, file, {
      contentType: mimeType,
      upsert: false
    });
    if (uploadError) throw uploadError;

    try {
      const { error } = await api.from(table).insert({
        [key]: conversationId,
        sender_id: senderId,
        body: message,
        media_path: mediaPath,
        media_type: mediaType,
        file_name: String(file.name || `${mediaType}.${mimeType.split("/")[1]}`).slice(0, 255),
        mime_type: mimeType,
        media_size: file.size
      });
      if (error) throw error;
    } catch (error) {
      try {
        const { error: cleanupError } = await api.storage.from("message-media").remove([mediaPath]);
        if (cleanupError) console.error("Could not remove chat media after its message failed to save.", cleanupError);
      } catch (cleanupError) {
        console.error("Could not remove chat media after its message failed to save.", cleanupError);
      }
      throw error;
    }
  };

  window.wallBackend = {
    configured,
    client,
    async getSession() {
      if (!client) return null;
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      return data.session;
    },
    onAuthChange(callback) {
      if (!client) return () => {};
      const { data } = client.auth.onAuthStateChange((event, session) => callback(session, event));
      return () => data.subscription.unsubscribe();
    },
    async signUp({ email, password, name, handle }) {
      const api = requireClient();
      const normalizedHandle = normalizeHandle(handle);
      const { data, error } = await api.auth.signUp({
        email,
        password,
        options: { data: { display_name: name, handle: normalizedHandle } }
      });
      if (error) throw error;
      return data;
    },
    async signIn({ email, password }) {
      const { data, error } = await requireClient().auth.signInWithPassword({ email, password });
      if (error) throw error;
      return data;
    },
    async signOut() {
      const { error } = await requireClient().auth.signOut();
      if (error) throw error;
    },
    async deleteAccount() {
      const api = requireClient();
      const { data: sessionData, error: sessionError } = await api.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) throw new Error("You must be signed in to delete your account.");
      const { data, error } = await api.functions.invoke("delete-account");
      if (error) throw error;
      const { error: signOutError } = await api.auth.signOut({ scope: "local" });
      if (signOutError) throw signOutError;
      return data;
    },
    async sendPasswordReset(email) {
      const redirectTo = window.location.href.split(/[?#]/, 1)[0];
      const { error } = await requireClient().auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
    },
    async getProfile(userId) {
      const { data, error } = await requireClient().from("profiles").select("id, display_name, handle, avatar_url, banner_url").eq("id", userId).single();
      if (error) throw error;
      return data;
    },
    async updateProfile({ userId, name, handle, image, bannerImage, updateHandle = false }) {
      const api = requireClient();
      const normalizedHandle = normalizeHandle(handle);
      if (bannerImage && bannerImage.type !== "image/jpeg") throw new Error("Profile banners must be JPG images.");
      if (bannerImage && bannerImage.size > 10 * 1024 * 1024) throw new Error("Profile banners must be 10 MB or smaller.");
      let avatarUrl = null;
      let bannerUrl = null;
      const uploadedPaths = [];
      const uploadProfileImage = async (file) => {
        const extension = file.name.split(".").pop().toLowerCase();
        const path = `${userId}/${crypto.randomUUID()}.${extension}`;
        const { error } = await api.storage.from("post-images").upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        uploadedPaths.push(path);
        return api.storage.from("post-images").getPublicUrl(path).data.publicUrl;
      };
      try {
        if (image) avatarUrl = await uploadProfileImage(image);
        if (bannerImage) {
          bannerUrl = await uploadProfileImage(bannerImage);
        }
        const updates = { display_name: name };
        if (updateHandle) updates.handle = normalizedHandle;
        if (avatarUrl) updates.avatar_url = avatarUrl;
        if (bannerUrl) updates.banner_url = bannerUrl;
        const { error } = await api.from("profiles").update(updates).eq("id", userId);
        if (error) throw error;
      } catch (error) {
        if (uploadedPaths.length) {
          const { error: cleanupError } = await api.storage.from("post-images").remove(uploadedPaths);
          if (cleanupError) console.error("Unable to clean up uploaded profile images.", cleanupError);
        }
        throw error;
      }
      return { avatarUrl, bannerUrl };
    },
    async getPosts({ followingOnly = false } = {}) {
      const api = requireClient();
      let query = api.from("posts").select("id, author_id, body, image_url, video_path, video_duration_seconds, media_type, visibility, created_at, profiles:profiles!posts_author_id_fkey(id, display_name, handle, avatar_url, banner_url), comments(id, body, created_at, profiles:profiles!comments_author_id_fkey(id, display_name, handle)), post_likes(user_id)").order("created_at", { ascending: false }).limit(50);
      if (followingOnly) {
        const { data: authData, error: authError } = await api.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) return [];
        const { data: follows, error: followError } = await api.from("follows").select("followed_id").eq("follower_id", authData.user.id);
        if (followError) throw followError;
        const ids = follows.map((follow) => follow.followed_id);
        if (!ids.length) return [];
        query = query.in("author_id", ids);
      }
      const { data, error } = await query;
      if (error) throw error;
      return Promise.all(data.map(async (post) => {
        if (!post.video_path) return post;
        const { data: signedUrl, error: signedUrlError } = await api.storage.from("post-videos").createSignedUrl(post.video_path, 86400);
        if (signedUrlError) throw signedUrlError;
        return { ...post, video_url: signedUrl.signedUrl };
      }));
    },
    async getStories() {
      const { data, error } = await requireClient().from("stories")
        .select("id, author_id, body, image_url, created_at, expires_at, profiles:profiles!stories_author_id_fkey(id, display_name, handle, avatar_url)")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
    async deleteStory(storyId) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Conectează-te pentru a șterge povești.");
      const { data, error } = await api.from("stories")
        .delete()
        .eq("id", storyId)
        .eq("author_id", authData.user.id)
        .select("image_url")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Povestea nu există sau nu îți aparține.");

      let imageCleanupFailed = false;
      if (data.image_url) {
        try {
          const imageUrl = new URL(data.image_url);
          const prefix = "/storage/v1/object/public/post-images/";
          const encodedPath = imageUrl.pathname.startsWith(prefix) ? imageUrl.pathname.slice(prefix.length) : "";
          const [ownerId, encodedFileName, ...extraPath] = encodedPath.split("/");
          if (imageUrl.origin !== new URL(config.supabaseUrl).origin
            || ownerId !== authData.user.id
            || !encodedFileName
            || extraPath.length) {
            imageCleanupFailed = true;
            console.warn("The story was deleted, but its image URL was not a recognized owned storage object.");
          } else {
            const storagePath = `${ownerId}/${decodeURIComponent(encodedFileName)}`;
            const { error: cleanupError } = await api.storage.from("post-images").remove([storagePath]);
            if (cleanupError) {
              imageCleanupFailed = true;
              console.error("The story was deleted, but its image could not be removed.", cleanupError);
            }
          }
        } catch (cleanupError) {
          imageCleanupFailed = true;
          console.error("The story was deleted, but its image could not be removed.", cleanupError);
        }
      }
      return { imageCleanupFailed };
    },
    async publishStory({ body, image }) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Conectează-te înainte să publici o poveste.");
      let imageUrl = null;
      let uploadedPath = null;
      if (image) {
        const extension = image.name.split(".").pop().toLowerCase();
        uploadedPath = `${authData.user.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await api.storage.from("post-images").upload(uploadedPath, image, { contentType: image.type, upsert: false });
        if (uploadError) throw uploadError;
        imageUrl = api.storage.from("post-images").getPublicUrl(uploadedPath).data.publicUrl;
      }
      const { data, error } = await api.from("stories").insert({
        author_id: authData.user.id,
        body,
        image_url: imageUrl
      }).select().single();
      if (error) {
        if (uploadedPath) {
          const { error: cleanupError } = await api.storage.from("post-images").remove([uploadedPath]);
          if (cleanupError) console.error("Unable to clean up the uploaded story image.", cleanupError);
        }
        throw error;
      }
      return data;
    },
    async publishPost({ body, image, video, videoDurationSeconds, visibility = "public" }) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Trebuie să te conectezi înainte să publici.");
      if (image && video) throw new Error("A post can include a photo or a video, but not both.");
      const videoMimeType = video?.type.split(";")[0].toLowerCase();
      if (video && !["video/mp4", "video/webm", "video/quicktime"].includes(videoMimeType)) throw new Error("Choose an MP4, WebM, or MOV video.");
      if (video && video.size > 50 * 1024 * 1024) throw new Error("Videos must be 50 MB or smaller.");
      if (video && (!Number.isFinite(videoDurationSeconds) || videoDurationSeconds <= 0 || videoDurationSeconds > 600)) throw new Error("Videos must be 10 minutes or shorter.");
      if (video && !["public", "followers", "private"].includes(visibility)) throw new Error("Choose a valid video audience.");
      let imageUrl = null;
      let uploadedImagePath = null;
      let uploadedVideoPath = null;
      if (image) {
        const extension = image.name.split(".").pop().toLowerCase();
        uploadedImagePath = `${authData.user.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await api.storage.from("post-images").upload(uploadedImagePath, image, { contentType: image.type, upsert: false });
        if (uploadError) throw uploadError;
        imageUrl = api.storage.from("post-images").getPublicUrl(uploadedImagePath).data.publicUrl;
      }
      if (video) {
        const extension = videoMimeType === "video/quicktime" ? "mov" : videoMimeType === "video/mp4" ? "mp4" : "webm";
        uploadedVideoPath = `${authData.user.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await api.storage.from("post-videos").upload(uploadedVideoPath, video, { contentType: videoMimeType, upsert: false });
        if (uploadError) throw uploadError;
      }
      const { data, error } = await api.from("posts").insert({
        author_id: authData.user.id,
        body,
        image_url: imageUrl,
        media_type: video ? "video" : image ? "image" : "text",
        video_path: uploadedVideoPath,
        video_duration_seconds: video ? videoDurationSeconds : null,
        visibility: video ? visibility : "public"
      }).select().single();
      if (error) {
        if (uploadedImagePath) {
          const { error: cleanupError } = await api.storage.from("post-images").remove([uploadedImagePath]);
          if (cleanupError) console.error("Unable to clean up the uploaded post image.", cleanupError);
        }
        if (uploadedVideoPath) await removeOwnedVideo(api, authData.user.id, uploadedVideoPath);
        throw error;
      }
      return data;
    },
    async deletePost(postId) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Conectează-te pentru a șterge postări.");
      const { data, error } = await api.from("posts")
        .delete()
        .eq("id", postId)
        .eq("author_id", authData.user.id)
        .select("image_url, video_path")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Postarea nu există sau nu îți aparține.");

      let mediaCleanupFailed = false;
      if (data.image_url) {
        try {
          const storagePath = getOwnedImagePath(data.image_url, authData.user.id);
          if (!storagePath) {
            mediaCleanupFailed = true;
            console.warn("The post was deleted, but its image URL was not a recognized owned storage object.");
          } else {
          const { error: cleanupError } = await api.storage.from("post-images").remove([storagePath]);
          if (cleanupError) {
            mediaCleanupFailed = true;
            console.error("The post was deleted, but its image could not be removed.", cleanupError);
          }
          }
        } catch (cleanupError) {
          mediaCleanupFailed = true;
          console.error("The post was deleted, but its image could not be removed.", cleanupError);
        }
      }
      if (await removeOwnedVideo(api, authData.user.id, data.video_path)) mediaCleanupFailed = true;
      return { mediaCleanupFailed };
    },
    async toggleLike(postId, liked) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Conectează-te pentru a aprecia postările.");
      const result = liked
        ? await api.from("post_likes").insert({ post_id: postId, user_id: authData.user.id })
        : await api.from("post_likes").delete().eq("post_id", postId).eq("user_id", authData.user.id);
      if (result.error && !(liked && result.error.code === "23505")) throw result.error;
    },
    async toggleSave(postId, saved) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Conectează-te pentru a salva postări.");
      const result = saved
        ? await api.from("saved_posts").insert({ post_id: postId, user_id: authData.user.id })
        : await api.from("saved_posts").delete().eq("post_id", postId).eq("user_id", authData.user.id);
      if (result.error && !(saved && result.error.code === "23505")) throw result.error;
    },
    async getSavedIds() {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) return [];
      const { data, error } = await api.from("saved_posts").select("post_id").eq("user_id", authData.user.id);
      if (error) throw error;
      return data.map((entry) => entry.post_id);
    },
    async getLikedIds() {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) return [];
      const { data, error } = await api.from("post_likes").select("post_id").eq("user_id", authData.user.id);
      if (error) throw error;
      return data.map((entry) => entry.post_id);
    },
    async addComment(postId, body) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Conectează-te pentru a comenta.");
      const { error } = await api.from("comments").insert({ post_id: postId, author_id: authData.user.id, body });
      if (error) throw error;
    },
    async toggleFollow(userId, following) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Conectează-te pentru a te abona la persoane.");
      const result = following
        ? await api.from("follows").insert({ follower_id: authData.user.id, followed_id: userId })
        : await api.from("follows").delete().eq("follower_id", authData.user.id).eq("followed_id", userId);
      if (result.error && !(following && result.error.code === "23505")) throw result.error;
    },
    async getFollowedIds() {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) return [];
      const { data, error } = await api.from("follows").select("followed_id").eq("follower_id", authData.user.id);
      if (error) throw error;
      return data.map((entry) => entry.followed_id);
    },
    async getFollowerIds() {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) return [];
      const { data, error } = await api.from("follows").select("follower_id").eq("followed_id", authData.user.id);
      if (error) throw error;
      return data.map((entry) => entry.follower_id);
    },
    async getFollowingProfiles() {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) return [];
      const { data, error } = await api.from("follows")
        .select("followed:profiles!follows_followed_id_fkey(id, display_name, handle, avatar_url)")
        .eq("follower_id", authData.user.id);
      if (error) throw error;
      return data.map((row) => row.followed);
    },
    async getChatContacts({ matrixMode = false } = {}) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) return [];
      const { data: follows, error: followsError } = await api.from("follows")
        .select("followed:profiles!follows_followed_id_fkey(id, display_name, handle, avatar_url)")
        .eq("follower_id", authData.user.id);
      if (followsError) throw followsError;
      const { data: conversations, error: conversationsError } = await api.from("direct_conversations")
        .select("id, user_a, user_b, matrix_room_id, created_at, user_a_profile:profiles!direct_conversations_user_a_fkey(id, display_name, handle, avatar_url), user_b_profile:profiles!direct_conversations_user_b_fkey(id, display_name, handle, avatar_url)")
        .order("created_at", { ascending: false });
      if (conversationsError) throw conversationsError;

      const contacts = new Map();
      for (const row of follows) {
        contacts.set(row.followed.id, { ...row.followed, isFollowing: true });
      }
      for (const conversation of conversations) {
        const otherUserId = conversation.user_a === authData.user.id ? conversation.user_b : conversation.user_a;
        const profile = conversation.user_a === authData.user.id
          ? conversation.user_b_profile
          : conversation.user_a_profile;
        const existing = contacts.get(otherUserId);
        contacts.set(otherUserId, {
          ...(existing || profile),
          isFollowing: Boolean(existing),
          conversationId: conversation.id,
          matrixRoomId: conversation.matrix_room_id
        });
      }

      const results = [...contacts.values()];
      if (!matrixMode || !results.length) return results;
      const { data: identities, error: identitiesError } = await api.from("matrix_identities")
        .select("user_id, matrix_user_id")
        .in("user_id", results.map((profile) => profile.id));
      if (identitiesError) throw identitiesError;
      const matrixIds = new Map(identities.map((identity) => [identity.user_id, identity.matrix_user_id]));
      return results.map((profile) => ({ ...profile, matrixUserId: matrixIds.get(profile.id) || null }));
    },
    async getOwnMatrixIdentity() {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) return null;
      const { data, error } = await api.from("matrix_identities")
        .select("matrix_user_id")
        .eq("user_id", authData.user.id)
        .maybeSingle();
      if (error) throw error;
      return data?.matrix_user_id || null;
    },
    async saveMatrixIdentity(matrixUserId) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Conectează-te la The Wall înainte de a lega contul Matrix.");
      if (!/^@[^:\s]+:[^\s]+$/.test(matrixUserId)) throw new Error("Introdu un ID Matrix valid, de exemplu @nume:matrix.org.");
      const { error } = await api.from("matrix_identities").upsert({
        user_id: authData.user.id,
        matrix_user_id: matrixUserId,
        updated_at: new Date().toISOString()
      }, { onConflict: "user_id" });
      if (error) throw error;
    },
    async removeMatrixIdentity() {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Conectează-te la The Wall înainte de a deconecta Matrix.");
      const { error } = await api.from("matrix_identities").delete().eq("user_id", authData.user.id);
      if (error) throw error;
    },
    async getDirectConversations() {
      const { data, error } = await requireClient().from("direct_conversations")
        .select("id, user_a, user_b, matrix_room_id, created_at, user_a_profile:profiles!direct_conversations_user_a_fkey(id, display_name, handle, avatar_url), user_b_profile:profiles!direct_conversations_user_b_fkey(id, display_name, handle, avatar_url)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    async getOrCreateDirectConversation(recipientId) {
      const { data, error } = await requireClient().rpc("get_or_create_direct_conversation", { recipient_id: recipientId });
      if (error) throw error;
      return data;
    },
    async getDirectMessages(conversationId) {
      const api = requireClient();
      const { data, error } = await api.from("direct_messages")
        .select("id, conversation_id, sender_id, body, media_path, media_type, file_name, mime_type, media_size, created_at")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return signMessageMedia(api, data.reverse());
    },
    async sendDirectMessage(conversationId, body) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Conectează-te pentru a trimite mesaje.");
      const message = body.trim();
      if (!message || message.length > 4000) throw new Error("Mesajele trebuie să aibă între 1 și 4000 de caractere.");
      const { error } = await api.from("direct_messages").insert({
        conversation_id: conversationId,
        sender_id: authData.user.id,
        body: message
      });
      if (error) throw error;
    },
    async sendDirectMedia(conversationId, body, file) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Sign in to send messages.");
      await sendStoredMessageMedia(api, {
        table: "direct_messages",
        key: "conversation_id",
        conversationId,
        senderId: authData.user.id,
        body,
        file,
        scope: "direct"
      });
    },
    async getGroupConversations() {
      const api = requireClient();
      const { data: groups, error: groupsError } = await api.from("group_conversations")
        .select("id, name, created_by, created_at")
        .order("created_at", { ascending: false });
      if (groupsError) throw groupsError;
      if (!groups.length) return [];
      const { data: memberships, error: membersError } = await api.from("group_conversation_members")
        .select("group_id, user_id")
        .in("group_id", groups.map((group) => group.id));
      if (membersError) throw membersError;
      const userIds = [...new Set(memberships.map((member) => member.user_id))];
      const { data: profiles, error: profilesError } = await api.from("profiles")
        .select("id, display_name, handle, avatar_url")
        .in("id", userIds);
      if (profilesError) throw profilesError;
      const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
      return groups.map((group) => ({
        ...group,
        members: memberships.filter((member) => member.group_id === group.id)
          .map((member) => ({ ...profileById.get(member.user_id), id: member.user_id }))
      }));
    },
    async createGroupConversation(name, memberIds) {
      const { data, error } = await requireClient().rpc("create_group_conversation", {
        p_name: name,
        p_member_ids: memberIds
      });
      if (error) throw error;
      return data;
    },
    async getGroupMessages(groupId) {
      const api = requireClient();
      const { data, error } = await api.from("group_messages")
        .select("id, group_id, sender_id, body, media_path, media_type, file_name, mime_type, media_size, created_at")
        .eq("group_id", groupId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return signMessageMedia(api, data.reverse());
    },
    async sendGroupMessage(groupId, body) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Sign in to send messages.");
      await sendStoredMessageMedia(api, {
        table: "group_messages",
        key: "group_id",
        conversationId: groupId,
        senderId: authData.user.id,
        body
      });
    },
    async sendGroupMedia(groupId, body, file) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Sign in to send messages.");
      await sendStoredMessageMedia(api, {
        table: "group_messages",
        key: "group_id",
        conversationId: groupId,
        senderId: authData.user.id,
        body,
        file,
        scope: "group"
      });
    },
    async setDirectConversationMatrixRoom(conversationId, roomId) {
      const { error } = await requireClient().rpc("set_direct_conversation_matrix_room", {
        conversation_id: conversationId,
        room_id: roomId
      });
      if (error) throw error;
    },
    subscribeDirectMessages(conversationId, callback) {
      const api = requireClient();
      const channel = api.channel(`direct-messages:${conversationId}`).on("postgres_changes", {
        event: "INSERT", schema: "public", table: "direct_messages", filter: `conversation_id=eq.${conversationId}`
      }, callback).subscribe();
      return () => api.removeChannel(channel);
    },
    subscribeGroupMessages(groupId, callback) {
      const api = requireClient();
      const channel = api.channel(`group-messages:${groupId}`).on("postgres_changes", {
        event: "INSERT", schema: "public", table: "group_messages", filter: `group_id=eq.${groupId}`
      }, callback).subscribe();
      return () => api.removeChannel(channel);
    },
    subscribeGroupMembership(userId, callback) {
      const api = requireClient();
      const channel = api.channel(`group-membership:${userId}`).on("postgres_changes", {
        event: "INSERT", schema: "public", table: "group_conversation_members", filter: `user_id=eq.${userId}`
      }, callback).subscribe();
      return () => api.removeChannel(channel);
    },
    subscribeCallSignals(userId, callback) {
      const api = requireClient();
      const channel = api.channel(`call-signals:${userId}`).on("postgres_changes", {
        event: "INSERT", schema: "public", table: "call_signals", filter: `recipient_id=eq.${userId}`
      }, callback).subscribe();
      return () => api.removeChannel(channel);
    },
    async sendCallSignal({ conversationId, recipientId, callId, type, payload = {} }) {
      const { data: authData, error: authError } = await requireClient().auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Sign in to make a call.");
      const { error } = await requireClient().from("call_signals").insert({
        conversation_id: conversationId,
        sender_id: authData.user.id,
        recipient_id: recipientId,
        call_id: callId,
        signal_type: type,
        payload
      });
      if (error) throw error;
    },
    async consumeCallSignal(signalId) {
      const { error } = await requireClient().from("call_signals").delete().eq("id", signalId);
      if (error) throw error;
    },
    subscribeDirectConversations(userId, callback) {
      const api = requireClient();
      const channel = api.channel(`direct-conversations:${userId}`)
        .on("postgres_changes", {
          event: "*", schema: "public", table: "direct_conversations", filter: `user_a=eq.${userId}`
        }, callback)
        .on("postgres_changes", {
          event: "*", schema: "public", table: "direct_conversations", filter: `user_b=eq.${userId}`
        }, callback)
        .subscribe();
      return () => api.removeChannel(channel);
    },
    async searchProfiles(value) {
      const { data, error } = await requireClient().from("profiles").select("id, display_name, handle, avatar_url").ilike("handle", `%${value.replace(/^@/, "")}%`).limit(10);
      if (error) throw error;
      return data;
    },
    async addFriendByHandle(handle) {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Conectează-te pentru a adăuga prieteni.");
      const { data: profile, error } = await api.from("profiles").select("id").eq("handle", handle.replace(/^@/, "").toLowerCase()).single();
      if (error) throw error;
      if (profile.id === authData.user.id) throw new Error("Nu te poți adăuga pe tine.");
      const { error: followError } = await api.from("follows").insert({ follower_id: authData.user.id, followed_id: profile.id });
      if (followError && followError.code !== "23505") throw followError;
    },
    async getNotifications() {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) return [];
      const { data, error } = await api.from("notifications").select("id, type, post_id, created_at, read, actor:profiles!notifications_actor_id_fkey(display_name, handle, avatar_url)").order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return data;
    },
    async markNotificationsRead() {
      const api = requireClient();
      const { data: authData, error: authError } = await api.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) return;
      const { error } = await api.from("notifications").update({ read: true }).eq("user_id", authData.user.id).eq("read", false);
      if (error) throw error;
    },
    subscribeNotifications(userId, callback) {
      const api = requireClient();
      const channel = api.channel(`notifications:${userId}`).on("postgres_changes", {
        event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}`
      }, callback).subscribe();
      return () => api.removeChannel(channel);
    }
  };
})();
