"""Builds a zip of a user's notes as Markdown files and puts it in object storage."""

import io
import os
import zipfile

import boto3
import psycopg

BUCKET = os.environ.get("EXPORT_BUCKET", "notes-hub-exports")


def fetch_notes(conn, owner_id):
    with conn.cursor() as cur:
        cur.execute("SELECT slug, title, content FROM notes WHERE owner_id = %s", (owner_id,))
        return cur.fetchall()


def build_archive(notes):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for slug, title, content in notes:
            archive.writestr(f"{slug}.md", f"# {title}\n\n{content}\n")
    return buffer.getvalue()


def upload_to_s3(owner_id, payload):
    s3 = boto3.client("s3")
    key = f"exports/{owner_id}.zip"
    s3.put_object(Bucket=BUCKET, Key=key, Body=payload, ContentType="application/zip")
    return s3.generate_presigned_url("get_object", Params={"Bucket": BUCKET, "Key": key}, ExpiresIn=3600)


def export_user(owner_id):
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        notes = fetch_notes(conn, owner_id)
    return upload_to_s3(owner_id, build_archive(notes))
