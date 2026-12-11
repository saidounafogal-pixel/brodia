export async function webp(file:File){
 if(file.size>15000000)throw Error("Choisissez une photo de moins de 15 Mo.");
 const image=await createImageBitmap(file);try{
 const ratio=Math.min(1,1400/Math.max(image.width,image.height)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Photo non prise en charge.");ctx.drawImage(image,0,0,canvas.width,canvas.height);
 const b=canvas.toDataURL("image/webp",.82);if(!b.startsWith("data:image/webp;base64,"))throw Error("Format WebP non pris en charge.");return b.split(",")[1]!;
 }finally{image.close();}
}
