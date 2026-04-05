import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
  OnInit,
} from '@angular/core';
import { HttpClient, HttpEventType, HttpEvent } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatCardModule } from '@angular/material/card';

interface Video {
  name: string;
  url: string;
  size: number;
  createdAt: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [
    CommonModule,
    MatIconModule,
    MatButtonModule,
    MatProgressBarModule,
    MatCardModule,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  private http = inject(HttpClient);

  videos = signal<Video[]>([]);
  uploadProgress = signal<number | null>(null);
  selectedVideo = signal<Video | null>(null);
  isUploading = signal(false);

  ngOnInit() {
    this.loadVideos();
  }

  loadVideos() {
    this.http.get<Video[]>('/api/videos').subscribe((videos) => {
      this.videos.set(videos);
    });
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
