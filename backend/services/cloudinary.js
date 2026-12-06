import { v2 as cloudinary } from 'cloudinary'
import httpError from '../middleware/httpError.js'

function configuredCloudinary() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } =
    process.env
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw httpError(503, 'Image storage is not configured.', true)
  }

  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  })
  return cloudinary
}

export function uploadImage(file) {
  const client = configuredCloudinary()

  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder: 'spendwise/tasks',
        resource_type: 'image',
        use_filename: true,
        unique_filename: true,
        overwrite: false,
      },
      (error, result) => {
        if (error || !result?.secure_url || !result.public_id) {
          console.error('Cloudinary image upload failed:', error || 'Missing upload result')
          reject(httpError(502, 'The image could not be uploaded. Please try again.', true))
          return
        }

        if (!result.secure_url.startsWith('https://')) {
          console.error('Cloudinary returned a non-HTTPS image URL')
          reject(httpError(502, 'The image provider returned an invalid URL.', true))
          return
        }

        resolve({
          secureUrl: result.secure_url,
          publicId: result.public_id,
          originalFilename: file.originalname,
        })
      },
    )
    stream.end(file.buffer)
  })
}

export async function deleteImages(attachments) {
  if (attachments.length === 0) return

  const client = configuredCloudinary()
  for (const attachment of attachments) {
    let result
    try {
      result = await client.uploader.destroy(attachment.publicId, {
        resource_type: 'image',
        type: 'upload',
        invalidate: true,
      })
    } catch (error) {
      console.error('Cloudinary image deletion failed:', error)
      throw httpError(502, 'An image could not be removed from storage.', true)
    }
    if (result.result !== 'ok' && result.result !== 'not found') {
      throw httpError(502, 'An image could not be removed from storage.', true)
    }
  }
}
