<?php

namespace App\Release;

class ReleaseService
{
    /**
     * Publish a release to public distribution.
     * 
     * Security: Verifies release status before publication to prevent
     * unverified or incomplete releases from being made public.
     */
    public function publishPublic(Release $release): bool
    {
        // Verify the release is in a publishable state
        if (!$this->verifyReleaseStatus($release)) {
            throw new \RuntimeException(
                'Release cannot be published: failed status verification',
                500
            );
        }
        
        // Verify release integrity
        if (!$this->verifyReleaseIntegrity($release)) {
            throw new \RuntimeException(
                'Release integrity check failed: checksum mismatch',
                500
            );
        }
        
        $release->publicly_published = true;
        $release->published_at = now();
        $release->save();
        
        \Log::info('Release published publicly', [
            'release_id' => $release->id,
            'version' => $release->version,
        ]);
        
        return true;
    }
    
    /**
     * Verify that a release has passed all required checks before publication.
     */
    private function verifyReleaseStatus(Release $release): bool
    {
        // Release must be in RELEASED status (not DRAFT, PENDING, or FAILED)
        if ($release->status !== Release::STATUS_RELEASED) {
            \Log::warning('Release publication blocked: invalid status', [
                'release_id' => $release->id,
                'current_status' => $release->status,
            ]);
            return false;
        }
        
        // Release must have passed QA checks
        if (!$release->qa_passed_at || $release->qa_passed_at->isPast()) {
            \Log::warning('Release publication blocked: QA not passed', [
                'release_id' => $release->id,
            ]);
            return false;
        }
        
        return true;
    }
    
    /**
     * Verify release integrity via checksum validation.
     */
    private function verifyReleaseIntegrity(Release $release): bool
    {
        if (empty($release->checksum)) {
            \Log::error('Release publication blocked: missing checksum', [
                'release_id' => $release->id,
            ]);
            return false;
        }
        
        $actualChecksum = $this->computeChecksum($release);
        
        if (!hash_equals($release->checksum, $actualChecksum)) {
            \Log::critical('Release integrity check failed', [
                'release_id' => $release->id,
                'expected' => $release->checksum,
                'actual' => $actualChecksum,
            ]);
            return false;
        }
        
        return true;
    }
    
    private function computeChecksum(Release $release): string
    {
        $artifactPath = storage_path('app/releases/' . $release->id . '.tar.gz');
        return hash_file('sha256', $artifactPath);
    }
}
