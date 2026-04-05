import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
  afterNextRender,
  computed,
} from '@angular/core';
import { HttpClient, HttpEventType, HttpEvent } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatCardModule } from '@angular/material/card';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';

interface Video {
  name: string;
  url: string;
  size: number;
  createdAt: string;
  likes?: number;
  comments?: number;
  caption?: string;
  user?: {
    name: string;
    avatar: string;
  };
}

interface UserProfile {
  name: string;
  avatar: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [
    CommonModule,
    FormsModule,
    MatIconModule,
    MatButtonModule,
    MatProgressBarModule,
    MatCardModule,
    MatInputModule,
    MatFormFieldModule,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private http = inject(HttpClient);

  videos = signal<Video[]>([]);
  uploadProgress = signal<number | null>(null);
  selectedVideo = signal<Video | null>(null);
  isUploading = signal(false);
  activeTab = signal('home');
  searchQuery = signal('');

  currentUser = signal<UserProfile>({
    name: 'Usuario Nuevo',
    avatar: 'https://picsum.photos/seed/default/100/100',
  });

  filteredVideos = computed(() => {
    const query = this.searchQuery().toLowerCase();
    const allVideos = this.videos();
    const tab = this.activeTab();
    const user = this.currentUser();

    let filtered = allVideos;

    if (tab === 'explore') {
      // Show videos with most likes first in explore
      filtered = [...allVideos].sort((a, b) => (b.likes || 0) - (a.likes || 0));
    } else if (tab === 'profile') {
      // Show only current user's videos
      filtered = allVideos.filter((v) => v.user?.name === user.name);
    }

    if (query) {
      filtered = filtered.filter((v) => v.name.toLowerCase().includes(query));
    }

    return filtered;
  });

  constructor() {
    afterNextRender(() => {
      this.loadProfile();
      this.loadVideos();
    });
  }

  loadProfile() {
    const saved = localStorage.getItem('vidvault_profile');
    if (saved) {
      try {
        this.currentUser.set(JSON.parse(saved));
      } catch (e) {
        console.error('Error loading profile', e);
      }
    } else {
      // Generate a random initial profile
      const randomId = Math.floor(Math.random() * 1000);
      const initial = {
        name: `Usuario_${randomId}`,
        avatar: `https://picsum.photos/seed/${randomId}/100/100`,
      };
      this.currentUser.set(initial);
      this.saveProfile(initial);
    }
  }

  saveProfile(profile: UserProfile) {
    localStorage.setItem('vidvault_profile', JSON.stringify(profile));
    this.currentUser.set({ ...profile });
  }

  updateProfileName(name: string) {
    const updated = { ...this.currentUser(), name };
    this.saveProfile(updated);
  }

  updateProfileAvatar() {
    const randomId = Math.floor(Math.random() * 1000);
    const updated = { ...this.currentUser(), avatar: `https://picsum.photos/seed/${randomId}/100/100` };
    this.saveProfile(updated);
  }

  loadVideos() {
    this.http.get<Video[]>('/api/videos').subscribe({
      next: (videos) => {
        this.videos.set(videos);
      },
      error: (err) => {
        console.error('Error loading videos:', err);
      },
    });
  }

  isDarkMode = signal(false);
  pendingCaption = signal('');
  showUploadModal = signal(false);
  selectedFile: File | null = null;

  toggleDarkMode() {
    this.isDarkMode.update((v) => !v);
    if (this.isDarkMode()) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }

  openUploadModal(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.selectedFile = input.files[0];
      this.showUploadModal.set(true);
    }
  }

  confirmUpload() {
    if (this.selectedFile) {
      this.uploadFile(this.selectedFile, this.pendingCaption());
      this.closeUploadModal();
    }
  }

  closeUploadModal() {
    this.showUploadModal.set(false);
    this.pendingCaption.set('');
    this.selectedFile = null;
  }

  uploadFile(file: File, caption: string) {
    const formData = new FormData();
    formData.append('video', file);
    formData.append('userName', this.currentUser().name);
    formData.append('userAvatar', this.currentUser().avatar);
    formData.append('caption', caption);

    this.isUploading.set(true);
    this.uploadProgress.set(0);

    this.http
      .post('/api/upload', formData, {
        reportProgress: true,
        observe: 'events',
      })
      .subscribe({
        next: (event: HttpEvent<unknown>) => {
          if (event.type === HttpEventType.UploadProgress) {
            this.uploadProgress.set(Math.round((100 * event.loaded) / (event.total || 1)));
          } else if (event.type === HttpEventType.Response) {
            this.isUploading.set(false);
            this.uploadProgress.set(null);
            this.loadVideos();
          }
        },
        error: (err) => {
          console.error('Upload failed', err);
          this.isUploading.set(false);
          this.uploadProgress.set(null);
        },
      });
  }

  toggleLike(video: Video) {
    this.http.post<{ success: boolean; likes: number }>(`/api/videos/${video.name}/like`, {}).subscribe({
      next: (res) => {
        if (res.success) {
          this.videos.update((list) =>
            list.map((v) =>
              v.name === video.name ? { ...v, likes: res.likes } : v
            )
          );
        }
      },
    });
  }

  deleteVideo(video: Video) {
    if (confirm(`¿Estás seguro de que quieres eliminar "${video.name}"?`)) {
      this.http.delete(`/api/videos/${video.name}`).subscribe({
        next: () => {
          this.videos.update((list) => list.filter((v) => v.name !== video.name));
        },
      });
    }
  }

  setTab(tab: string) {
    this.activeTab.set(tab);
  }

  onFileSelected(event: Event) {
    this.openUploadModal(event);
  }

  selectVideo(video: Video) {
    this.selectedVideo.set(video);
  }

  formatSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}
