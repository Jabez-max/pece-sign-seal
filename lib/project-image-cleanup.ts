import dbConnect from '@/lib/mongodb';
import Project from '@/models/Project';
import { deleteProjectImage } from '@/lib/cloudinary';

const PROJECT_IMAGE_FOLDER = 'pece-sign-seal/projects/';

interface CleanupResult {
  deleted: string[];
  skipped: string[];
  failed: string[];
}

export async function cleanupUnusedProjectImages(
  publicIds: string[]
): Promise<CleanupResult> {
  const result: CleanupResult = {
    deleted: [],
    skipped: [],
    failed: [],
  };

  // Remove empty values and duplicate IDs.
  const uniquePublicIds = [
    ...new Set(
      publicIds
        .map((id) => id?.trim())
        .filter((id): id is string => Boolean(id))
    ),
  ];

  if (uniquePublicIds.length === 0) {
    return result;
  }

  try {
    await dbConnect();

    for (const publicId of uniquePublicIds) {
      // Only allow deletion of PECE project images.
      // This prevents deletion of inquiry documents or unrelated assets.
      if (!publicId.startsWith(PROJECT_IMAGE_FOLDER)) {
        result.skipped.push(publicId);
        continue;
      }

      // Check whether another project still references this image.
      const stillInUse = await Project.exists({
        $or: [
          { 'coverImage.publicId': publicId },
          { 'gallery.publicId': publicId },
        ],
      });

      if (stillInUse) {
        result.skipped.push(publicId);
        continue;
      }

      try {
        const deletion = await deleteProjectImage(publicId);

        if (
          deletion.result === 'ok' ||
          deletion.result === 'not found'
        ) {
          result.deleted.push(publicId);
        } else {
          result.failed.push(publicId);

          console.error(
            `Cloudinary did not confirm deletion for ${publicId}:`,
            deletion.result
          );
        }
      } catch (error) {
        result.failed.push(publicId);

        console.error(
          `Failed to delete Cloudinary image ${publicId}:`,
          error
        );
      }
    }
  } catch (error) {
    console.error(
      'Project image cleanup process failed:',
      error
    );

    result.failed.push(
      ...uniquePublicIds.filter(
        (id) => !result.deleted.includes(id) &&
          !result.skipped.includes(id)
      )
    );
  }

  return result;
}