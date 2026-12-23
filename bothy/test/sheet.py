import sys
from PIL import Image
names=sys.argv[1:]
a=[Image.open(f'shots/{n}.png').convert('RGB') for n in names]
w,h=a[0].size
o=Image.new('RGB',(w*2,h*((len(a)+1)//2)))
for i,x in enumerate(a): o.paste(x,((i%2)*w,(i//2)*h))
o.save('shots/sheet.png')
