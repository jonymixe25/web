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
  user?: {
    name: string;
    avatar: string;
  };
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

  filteredVideos = computed(() => {
    const query = this.searchQuery().toLowerCase();
    const allVideos = this.videos();
    const tab = this.activeTab();

    let filtered = allVideos;

    if (tab === 'explore') {
      // Show videos with most likes first in explore
      filtered = [...allVideos].sort((a, b) => (b.likes || 0) - (a.likes || 0));
    }

    if (query) {
      filtered = filtered.filter((v) => v.name.toLowerCase().includes(query));
    }

    return filtered;
  });

  constructor() {
    afterNextRender(() => {
      this.loadVideos();
    });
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
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.uploadFile(input.files[0]);
    }
  }

  uploadFile(file: File) {
    const formData = new FormData();
    formData.append('video', file);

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
